/**
 * The offline scan buffer. Every scan is written to the phone first and sent second, also
 * when there is a connection, so there is one path and no moment where a scan can get lost.
 *
 * Sending is safe to repeat: the scan ID is created here, and the server stores each ID once.
 * This file has no React Native imports, so the rules can be tested on their own.
 */
import { ApiError } from './api';
import type { ChecklistItem, SyncResult } from './types';

export interface QueuedScan {
  scanId: string;
  userId: string;
  qrToken: string;
  roomId: string;
  roomName: string;
  scannedAt: string;
  checklist: ChecklistItem[];
  photoUri: string | null;
  /** scan: not sent yet. photo: scan stored, photo still to upload. rejected: will never be accepted. */
  state: 'scan' | 'photo' | 'rejected';
  problem: string | null;
}

export interface QueueDependencies {
  storage: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
  sendScans(token: string, scans: object[]): Promise<SyncResult[]>;
  sendPhoto(token: string, scanId: string, uri: string): Promise<unknown>;
  deletePhoto(uri: string): void;
}

export interface SyncOutcome {
  synced: number;
  /** The server refused the token. The scans stay here until the next sign-in. */
  sessionEnded: boolean;
}

const KEY = 'scan-queue';
const BATCH = 25;

const isSessionError = (error: unknown) => error instanceof ApiError && error.statusCode === 401;

/** A refusal that will be the same next time, unlike an outage or a rate limit. */
const isPermanent = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && ![401, 408, 429].includes(error.statusCode);

export function createScanQueue({ storage, sendScans, sendPhoto, deletePhoto }: QueueDependencies) {
  let items: readonly QueuedScan[] = [];
  let lastWrite: Promise<void> = Promise.resolve();
  let running: Promise<SyncOutcome> | null = null;
  const listeners = new Set<() => void>();

  const loaded = storage.getItem(KEY).then((saved) => {
    if (!saved) return;
    items = [...(JSON.parse(saved) as QueuedScan[]), ...items];
    listeners.forEach((listener) => listener());
  });

  /** Updates memory at once and writes to disk in order, so a slow write cannot undo a newer one. */
  function update(next: readonly QueuedScan[]): Promise<void> {
    items = next;
    listeners.forEach((listener) => listener());
    const snapshot = JSON.stringify(next);
    lastWrite = lastWrite.catch(() => {}).then(() => storage.setItem(KEY, snapshot));
    return lastWrite;
  }

  const change = (scanId: string, fields: Partial<QueuedScan>) =>
    update(items.map((item) => (item.scanId === scanId ? { ...item, ...fields } : item)));

  function remove(scanId: string) {
    const photo = items.find((item) => item.scanId === scanId)?.photoUri;
    if (photo) deletePhoto(photo);
    return update(items.filter((item) => item.scanId !== scanId));
  }

  async function run(token: string, userId: string): Promise<SyncOutcome> {
    await loaded;
    let synced = 0;
    const waiting = (state: QueuedScan['state']) => items.filter((item) => item.userId === userId && item.state === state);

    try {
      for (let batch = waiting('scan').slice(0, BATCH); batch.length > 0; batch = waiting('scan').slice(0, BATCH)) {
        const results = await sendScans(
          token,
          batch.map(({ scanId, qrToken, scannedAt, checklist }) => ({
            scan_id: scanId, qr_token: qrToken, scanned_at: scannedAt, checklist,
          })),
        );
        for (const item of batch) {
          const result = results.find(({ scan_id }) => scan_id === item.scanId);
          if (!result) throw new Error('The server did not answer for every scan');
          if (result.status === 'rejected') {
            await change(item.scanId, { state: 'rejected', problem: result.message ?? 'The server refused this scan' });
            continue;
          }
          // "duplicate" means an earlier attempt arrived but its answer got lost. Just as good.
          synced += 1;
          if (item.photoUri) await change(item.scanId, { state: 'photo' });
          else await remove(item.scanId);
        }
      }

      for (const item of waiting('photo')) {
        try {
          await sendPhoto(token, item.scanId, item.photoUri as string);
          await remove(item.scanId);
        } catch (error) {
          if (!isPermanent(error)) throw error;
          await change(item.scanId, { state: 'rejected', problem: `The cleaning is confirmed, but not the photo: ${error.message}` });
        }
      }
    } catch (error) {
      // Offline or an outage: everything not confirmed is still in the queue for the next try.
      return { synced, sessionEnded: isSessionError(error) };
    }
    return { synced, sessionEnded: false };
  }

  return {
    loaded,
    getItems: () => items,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Resolves once the scan is on disk. */
    async add(scan: Omit<QueuedScan, 'state' | 'problem'>) {
      await loaded;
      await update([...items, { ...scan, state: 'scan', problem: null }]);
    },
    remove,
    /** Sends what is waiting. Calls that overlap share one run. */
    sync(token: string, userId: string): Promise<SyncOutcome> {
      running ??= run(token, userId).finally(() => {
        running = null;
      });
      return running;
    },
  };
}
