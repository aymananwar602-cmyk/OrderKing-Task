/** Shapes returned by the API in /backend. */

export type Frequency = 'daily' | 'weekdays' | 'weekly';
export type Timing = 'on_time' | 'late' | 'extra';
export type RoomState = 'due' | 'done' | 'overdue' | 'idle';

export interface Summary {
  date: string;
  timezone: string;
  cleanings_today: number;
  planned_today: number;
  planned_done_today: number;
  overdue_today: number;
  missed_week: number;
  staff_on_duty: number;
  staff_active_today: number;
  rooms: SummaryRoom[];
  week: { date: string; done: number; missed: number }[];
}

export interface SummaryRoom {
  id: string;
  name: string;
  floor: number;
  status: RoomState;
  next_deadline: string | null;
  last_scanned_at: string | null;
}

export interface Schedule {
  id: string;
  room_id: string;
  assigned_to: string;
  assignee: { id: string; name: string } | null;
  frequency: Frequency;
  weekday: number | null;
  window_start: string;
  window_end: string;
  is_active: boolean;
}

export interface Room {
  id: string;
  name: string;
  floor: number;
  checklist: string[];
  is_active: boolean;
  qr_token: string;
  qr_payload: string;
  schedules: Schedule[];
}

export interface Staff {
  id: string;
  name: string;
  email: string;
}

export interface Scan {
  id: string;
  scanned_at: string;
  synced_at: string;
  scan_date: string;
  timing: Timing;
  checklist: { label: string; done: boolean }[];
  photo_url: string | null;
  room: { id: string; name: string; floor: number } | null;
  staff: { id: string; name: string } | null;
  audit: { id: number; hash: string } | null;
}

export interface OverdueItem {
  schedule_id: string;
  room_id: string;
  room_name: string;
  floor: number;
  assigned_name: string;
  due_date: string;
  window_start_at: string;
  window_end_at: string;
  status: 'overdue' | 'missed';
}

export interface ChainCheck {
  valid: boolean;
  checked: number;
  broken_at: number | null;
  problem: string | null;
  head: string;
}

export interface Page<Item> {
  items: Item[];
  page: number;
  page_size: number;
  total: number;
}
