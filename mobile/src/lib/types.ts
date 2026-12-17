/** Shapes returned by the API in /backend. */

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'staff' | 'admin';
}

export type RoomStatus = 'due' | 'done' | 'overdue';

export interface MyRoom {
  schedule_id: string;
  room_id: string;
  name: string;
  floor: number;
  checklist: string[];
  window_start_at: string;
  window_end_at: string;
  status: RoomStatus;
  scanned_at: string | null;
}

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface Scan {
  id: string;
  scanned_at: string;
  synced_at: string;
  timing: 'on_time' | 'late' | 'extra';
  checklist: ChecklistItem[];
  photo_url: string | null;
  room: { id: string; name: string; floor: number } | null;
}

export interface SyncResult {
  scan_id: string;
  status: 'created' | 'duplicate' | 'rejected';
  scan?: Scan;
  message?: string;
}

export interface Page<Item> {
  items: Item[];
  page: number;
  page_size: number;
  total: number;
}
