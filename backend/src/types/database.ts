/** Mirrors supabase/migrations. `type` aliases, because supabase-js needs index-compatible rows. */

export type UserRole = 'staff' | 'admin';
export type Frequency = 'daily' | 'weekdays' | 'weekly';
export type Timing = 'on_time' | 'late' | 'extra';
export type RoomStatus = 'due' | 'done' | 'overdue';

export type ChecklistItem = { label: string; done: boolean };

export type ProfileRow = { id: string; name: string; email: string; role: UserRole; created_at: string };

export type RoomRow = {
  id: string;
  name: string;
  floor: number;
  qr_token: string;
  checklist: string[];
  is_active: boolean;
  created_at: string;
};

export type ScheduleRow = {
  id: string;
  room_id: string;
  assigned_to: string;
  frequency: Frequency;
  weekday: number | null;
  window_start: string;
  window_end: string;
  is_active: boolean;
  active_from: string;
  deactivated_at: string | null;
  created_at: string;
};

export type ScanRow = {
  id: string;
  room_id: string;
  user_id: string;
  scanned_at: string;
  synced_at: string;
  checklist: ChecklistItem[];
  photo_url: string | null;
  schedule_id: string | null;
  scan_date: string;
  timing: Timing;
};

export type AuditRow = {
  id: number;
  scan_id: string;
  actor_id: string;
  action: 'scan_confirmed' | 'photo_attached';
  payload: Record<string, unknown>;
  created_at: string;
  prev_hash: string;
  hash: string;
};

export type MyRoom = {
  schedule_id: string;
  room_id: string;
  name: string;
  floor: number;
  checklist: string[];
  window_start_at: string;
  window_end_at: string;
  status: RoomStatus;
  scanned_at: string | null;
};

export type ReportRow = {
  schedule_id: string;
  room_id: string;
  room_name: string;
  floor: number;
  assigned_to: string;
  assigned_name: string;
  frequency: Frequency;
  due_date: string;
  window_start_at: string;
  window_end_at: string;
  scan_id: string | null;
  scanned_at: string | null;
  status: RoomStatus | 'missed';
};

export type ChainCheck = {
  valid: boolean;
  checked: number;
  broken_at: number | null;
  problem: string | null;
  head: string;
};

export type DashboardSummary = {
  date: string;
  timezone: string;
  cleanings_today: number;
  planned_today: number;
  planned_done_today: number;
  overdue_today: number;
  missed_week: number;
  staff_on_duty: number;
  staff_active_today: number;
  rooms: {
    id: string;
    name: string;
    floor: number;
    status: RoomStatus | 'idle';
    next_deadline: string | null;
    last_scanned_at: string | null;
  }[];
  week: { date: string; done: number; missed: number }[];
};

export type OverdueClaim = {
  schedule_id: string;
  due_date: string;
  room_name: string;
  floor: number;
  user_id: string;
  window_end_at: string;
};

type Relation<Key extends string, Target extends string, OneToOne extends boolean = false> = {
  foreignKeyName: Key;
  columns: string[];
  isOneToOne: OneToOne;
  referencedRelation: Target;
  referencedColumns: string[];
};

type Table<Row, Relations extends Relation<string, string>[] = []> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: Relations;
};

type Fn<Args, Returns> = { Args: Args; Returns: Returns };

export type Database = {
  public: {
    Tables: {
      app_settings: Table<{ id: boolean; timezone: string; early_scan_minutes: number }>;
      profiles: Table<ProfileRow>;
      rooms: Table<RoomRow>;
      cleaning_schedules: Table<
        ScheduleRow,
        [
          Relation<'cleaning_schedules_room_id_fkey', 'rooms'>,
          Relation<'cleaning_schedules_assigned_to_fkey', 'profiles'>,
        ]
      >;
      scans: Table<
        ScanRow,
        [Relation<'scans_room_id_fkey', 'rooms'>, Relation<'scans_user_id_fkey', 'profiles'>]
      >;
      audit_log: Table<AuditRow>;
      push_tokens: Table<{ token: string; user_id: string; updated_at: string }>;
      overdue_notifications: Table<{ schedule_id: string; due_date: string; sent_at: string }>;
    };
    Views: Record<never, never>;
    Functions: {
      confirm_scan: Fn<
        { p_scan_id: string; p_qr_token: string; p_scanned_at: string; p_checklist: ChecklistItem[] },
        { status: 'created' | 'duplicate'; scan_id: string }
      >;
      attach_scan_photo: Fn<{ p_scan_id: string; p_path: string }, string | null>;
      my_rooms_today: Fn<Record<PropertyKey, never>, MyRoom[]>;
      cleaning_report: Fn<{ p_from: string; p_to: string }, ReportRow[]>;
      dashboard_summary: Fn<Record<PropertyKey, never>, DashboardSummary>;
      verify_audit_chain: Fn<Record<PropertyKey, never>, ChainCheck>;
      claim_overdue_notifications: Fn<Record<PropertyKey, never>, OverdueClaim[]>;
    };
    Enums: { user_role: UserRole; schedule_frequency: Frequency };
    CompositeTypes: Record<never, never>;
  };
};
