import type { QueuedScan } from './scan-queue';
import type { MyRoom } from './types';

export interface TodayRoom extends MyRoom {
  /** Cleaned according to this phone, but the server does not know yet. */
  pendingSync: boolean;
}

/** Same grace period as the server: a scan shortly before the window opens counts for it. */
const EARLY_MS = 30 * 60_000;

/** Whether a scan at this moment counts for the planned cleaning, or comes too early for it. */
export const countsFor = (room: MyRoom, scannedAt: string) =>
  isSameDay(scannedAt, room.window_start_at) && Date.parse(scannedAt) >= Date.parse(room.window_start_at) - EARLY_MS;

/**
 * Today's rooms as they really are: the last list from the server, moved forward in time,
 * plus the scans that are still waiting on this phone.
 */
export function toTodayRooms(rooms: readonly MyRoom[], queue: readonly QueuedScan[], now: number): TodayRoom[] {
  const waiting = queue.filter((scan) => scan.state === 'scan');
  return rooms.map((room) => {
    if (room.status === 'done') return { ...room, pendingSync: false };

    const index = waiting.findIndex(
      (scan) => scan.roomId === room.room_id && countsFor(room, scan.scannedAt),
    );
    if (index >= 0) {
      const [scan] = waiting.splice(index, 1); // one scan fulfils one planned cleaning
      return { ...room, status: 'done', scanned_at: scan?.scannedAt ?? null, pendingSync: true };
    }
    return { ...room, status: now > Date.parse(room.window_end_at) ? 'overdue' : 'due', pendingSync: false };
  });
}

export const isSameDay = (a: string | number, b: string | number) =>
  new Date(a).toDateString() === new Date(b).toDateString();
