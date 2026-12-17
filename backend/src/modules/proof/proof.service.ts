import { AppError, unwrap } from '../../lib/errors.js';
import type { Db } from '../../lib/supabase.js';
import type { ChainCheck, ChecklistItem, Timing } from '../../types/database.js';

export interface ProofFilter {
  from: string;
  to: string;
  room_id?: string | undefined;
  user_id?: string | undefined;
}

export interface ProofRow {
  date: string;
  room: string;
  floor: number;
  staff: string;
  result: Timing | 'missed' | 'overdue';
  /** When it was scanned, or when the window closed for a cleaning that did not happen. */
  at: string;
  syncedAt: string | null;
  checklist: ChecklistItem[];
  hasPhoto: boolean;
  scanId: string | null;
  auditId: number | null;
  auditHash: string | null;
}

export interface Proof {
  filter: ProofFilter;
  roomName: string | null;
  staffName: string | null;
  timezone: string;
  rows: ProofRow[];
  chain: ChainCheck;
}

const PAGE = 500;
const MAX_ROWS = 10_000;

async function loadAllScans(db: Db, filter: ProofFilter) {
  const scans = [];
  for (let start = 0; ; start += PAGE) {
    let query = db
      .from('scans')
      .select('id, scanned_at, synced_at, scan_date, timing, checklist, photo_url, room:rooms(name, floor), staff:profiles(name)')
      .gte('scan_date', filter.from)
      .lte('scan_date', filter.to);
    if (filter.room_id) query = query.eq('room_id', filter.room_id);
    if (filter.user_id) query = query.eq('user_id', filter.user_id);
    const page = unwrap(await query.order('scanned_at').order('id').range(start, start + PAGE - 1));
    scans.push(...page);
    if (page.length < PAGE) return scans;
    if (scans.length >= MAX_ROWS) throw new AppError(400, 'Too many scans for one export. Choose a shorter period.');
  }
}

async function loadAuditEntries(db: Db, scanIds: string[]) {
  const entries = new Map<string, { id: number; hash: string }>();
  // IDs travel in the URL, so ask in chunks that fit.
  for (let start = 0; start < scanIds.length; start += 100) {
    const page = unwrap(
      await db
        .from('audit_log')
        .select('id, scan_id, hash')
        .eq('action', 'scan_confirmed')
        .in('scan_id', scanIds.slice(start, start + 100)),
    );
    for (const entry of page) entries.set(entry.scan_id, entry);
  }
  return entries;
}

/** Cleanings that happened plus the ones that did not: proof that hides gaps proves nothing. */
export async function loadProof(db: Db, filter: ProofFilter): Promise<Proof> {
  let missedQuery = db
    .rpc('cleaning_report', { p_from: filter.from, p_to: filter.to })
    .in('status', ['missed', 'overdue']);
  if (filter.room_id) missedQuery = missedQuery.eq('room_id', filter.room_id);
  if (filter.user_id) missedQuery = missedQuery.eq('assigned_to', filter.user_id);

  const nameOf = async (table: 'rooms' | 'profiles', id: string | undefined) => {
    if (!id) return null;
    const row = unwrap(await db.from(table).select('name').eq('id', id).maybeSingle());
    if (!row) throw new AppError(404, table === 'rooms' ? 'Room not found' : 'Staff member not found');
    return row.name;
  };

  const [scans, missed, chain, summary, roomName, staffName] = await Promise.all([
    loadAllScans(db, filter),
    missedQuery.then(unwrap),
    db.rpc('verify_audit_chain').then(unwrap),
    db.rpc('dashboard_summary').then(unwrap),
    nameOf('rooms', filter.room_id),
    nameOf('profiles', filter.user_id),
  ]);
  const audit = await loadAuditEntries(db, scans.map((scan) => scan.id));

  const rows: ProofRow[] = [
    ...scans.map((scan) => ({
      date: scan.scan_date,
      room: scan.room?.name ?? '',
      floor: scan.room?.floor ?? 0,
      staff: scan.staff?.name ?? '',
      result: scan.timing,
      at: scan.scanned_at,
      syncedAt: scan.synced_at,
      checklist: scan.checklist,
      hasPhoto: scan.photo_url !== null,
      scanId: scan.id,
      auditId: audit.get(scan.id)?.id ?? null,
      auditHash: audit.get(scan.id)?.hash ?? null,
    })),
    ...missed.map((item) => ({
      date: item.due_date,
      room: item.room_name,
      floor: item.floor,
      staff: item.assigned_name,
      result: item.status as 'missed' | 'overdue',
      at: item.window_end_at,
      syncedAt: null,
      checklist: [],
      hasPhoto: false,
      scanId: null,
      auditId: null,
      auditHash: null,
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  return { filter, roomName, staffName, timezone: summary.timezone, rows, chain };
}

export const RESULT_LABELS: Record<ProofRow['result'], string> = {
  on_time: 'On time',
  late: 'Late',
  extra: 'Extra',
  missed: 'Missed',
  overdue: 'Overdue',
};

export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}
