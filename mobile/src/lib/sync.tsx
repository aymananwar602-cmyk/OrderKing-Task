import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { request } from './api';
import { deletePhoto, photoForm } from './files';
import { useIsOnline } from './network';
import { createScanQueue, type QueuedScan } from './scan-queue';
import { useSession } from './session';
import type { SyncResult } from './types';

const RETRY_MS = 20_000;

export const scanQueue = createScanQueue({
  storage: AsyncStorage,
  sendScans: async (token, scans) =>
    (await request<{ results: SyncResult[] }>('/scans/sync', { method: 'POST', token, body: { scans } })).results,
  sendPhoto: async (token, scanId, uri) =>
    request(`/scans/${scanId}/photo`, { method: 'POST', token, form: await photoForm(uri) }),
  deletePhoto,
});

interface SyncState {
  /** This person's scans that the server has not fully stored. */
  queue: QueuedScan[];
  /** How many of them will be sent automatically. */
  pending: number;
  syncing: boolean;
  /** Goes up after each sync that stored something, so lists know when to reload. */
  version: number;
  syncNow(): Promise<void>;
}

const SyncContext = createContext<SyncState | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { session, expire } = useSession();
  const online = useIsOnline();
  const all = useSyncExternalStore(scanQueue.subscribe, scanQueue.getItems, scanQueue.getItems);
  const [syncing, setSyncing] = useState(false);
  const [version, setVersion] = useState(0);

  const token = session?.token;
  const userId = session?.user.id;
  const queue = useMemo(() => all.filter((item) => item.userId === userId), [all, userId]);
  const pending = queue.filter((item) => item.state !== 'rejected').length;

  const syncNow = useCallback(async () => {
    if (!token || !userId) return;
    setSyncing(true);
    const { synced, sessionEnded } = await scanQueue.sync(token, userId);
    setSyncing(false);
    if (synced > 0) setVersion((value) => value + 1);
    if (sessionEnded) await expire();
  }, [token, userId, expire]);

  // Try when something is waiting and the connection is back, then keep trying until it is empty.
  useEffect(() => {
    if (!online || pending === 0) return;
    void syncNow();
    const timer = setInterval(() => void syncNow(), RETRY_MS);
    return () => clearInterval(timer);
  }, [online, pending, syncNow]);

  // Timers sleep while the app is in the background, so try again when it returns.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pending > 0) void syncNow();
    });
    return () => subscription.remove();
  }, [pending, syncNow]);

  const value = useMemo(() => ({ queue, pending, syncing, version, syncNow }), [queue, pending, syncing, version, syncNow]);
  return <SyncContext value={value}>{children}</SyncContext>;
}

export function useSync(): SyncState {
  const value = use(SyncContext);
  if (!value) throw new Error('useSync needs a SyncProvider');
  return value;
}
