import { env } from '../config/env.js';
import { AppError, unwrap } from '../lib/errors.js';
import { serviceDb, type Db } from '../lib/supabase.js';
import type { ChecklistItem, Timing } from '../types/database.js';

const BUCKET = 'scan-photos';
const SIGNED_URL_SECONDS = 60 * 60;
const COLUMNS =
  'id, scanned_at, synced_at, scan_date, timing, checklist, photo_url, room:rooms(id, name, floor), staff:profiles(id, name)';

export interface ScanInput {
  scan_id: string;
  qr_token: string;
  scanned_at: string;
  checklist: ChecklistItem[];
}

export interface ScanView {
  id: string;
  scanned_at: string;
  synced_at: string;
  scan_date: string;
  timing: Timing;
  checklist: ChecklistItem[];
  photo_url: string | null;
  room: { id: string; name: string; floor: number } | null;
  staff: { id: string; name: string } | null;
}

export interface ScanFilter {
  user_id?: string | undefined;
  room_id?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

/** Replaces stored object paths with short-lived signed URLs, in one request for the whole page. */
async function signPhotos(scans: ScanView[]): Promise<ScanView[]> {
  const paths = scans.flatMap((scan) => scan.photo_url ?? []);
  if (paths.length === 0) return scans;

  const { data } = await serviceDb.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  const urls = new Map(data?.map((entry) => [entry.path, toPublicUrl(entry.signedUrl)]));
  return scans.map((scan) => ({ ...scan, photo_url: (scan.photo_url && urls.get(scan.photo_url)) || null }));
}

const toPublicUrl = (url: string | null) =>
  url && env.SUPABASE_PUBLIC_URL ? url.replace(new URL(url).origin, new URL(env.SUPABASE_PUBLIC_URL).origin) : url;

async function getScans(db: Db, ids: string[]): Promise<ScanView[]> {
  return signPhotos(unwrap(await db.from('scans').select(COLUMNS).in('id', ids)));
}

async function getScan(db: Db, id: string): Promise<ScanView> {
  const [scan] = await getScans(db, [id]);
  if (!scan) throw new AppError(404, 'Scan not found');
  return scan;
}

/** Records a cleaning. Repeating a call with the same scan_id returns the stored scan. */
export async function confirmScan(db: Db, input: ScanInput) {
  const { status } = unwrap(
    await db.rpc('confirm_scan', {
      p_scan_id: input.scan_id,
      p_qr_token: input.qr_token,
      p_scanned_at: input.scanned_at,
      p_checklist: input.checklist,
    }),
  );
  return { status, scan: await getScan(db, input.scan_id) };
}

/**
 * Handles each queued scan on its own: one bad QR code must not hold back the rest. Only
 * permanent problems are "rejected"; an outage fails the request so the phone tries again.
 */
export async function syncScans(db: Db, inputs: ScanInput[]) {
  const results = [];
  for (const input of inputs) {
    try {
      results.push({ scan_id: input.scan_id, ...(await confirmScan(db, input)) });
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      results.push({ scan_id: input.scan_id, status: 'rejected' as const, message: error.message });
    }
  }
  return results;
}

export async function listScans(db: Db, filter: ScanFilter, page: number, pageSize: number) {
  let query = db.from('scans').select(COLUMNS, { count: 'exact' });
  if (filter.user_id) query = query.eq('user_id', filter.user_id);
  if (filter.room_id) query = query.eq('room_id', filter.room_id);
  if (filter.from) query = query.gte('scan_date', filter.from);
  if (filter.to) query = query.lte('scan_date', filter.to);

  const start = (page - 1) * pageSize;
  const result = await query
    .order('scanned_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize - 1);

  // Asking for a page past the end is an empty page, not an error.
  if (result.status === 416) return { items: [], page, page_size: pageSize, total: 0 };
  return { items: await signPhotos(unwrap(result)), page, page_size: pageSize, total: result.count ?? 0 };
}

const IMAGE_TYPES = [
  { mime: 'image/jpeg', extension: 'jpg', matches: (b: Buffer) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  { mime: 'image/png', extension: 'png', matches: (b: Buffer) => b.subarray(1, 4).toString('latin1') === 'PNG' },
  {
    mime: 'image/webp',
    extension: 'webp',
    matches: (b: Buffer) =>
      b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
];

/** Stores the proof photo once. Retries are safe and can never replace an attached photo. */
export async function attachPhoto(db: Db, userId: string, scanId: string, file: Buffer) {
  const scan = unwrap(
    await db.from('scans').select('photo_url').eq('id', scanId).eq('user_id', userId).maybeSingle(),
  );
  if (!scan) throw new AppError(404, 'Scan not found');
  if (scan.photo_url) return getScan(db, scanId);

  // Look at the bytes: the file name and content type are whatever the client says they are.
  const type = IMAGE_TYPES.find((candidate) => candidate.matches(file));
  if (!type) throw new AppError(415, 'Upload a JPEG, PNG or WebP photo');

  const path = `${userId}/${scanId}.${type.extension}`;
  // Upsert, because an earlier attempt may have stored the file and then lost the connection.
  const upload = await serviceDb.storage.from(BUCKET).upload(path, file, { contentType: type.mime, upsert: true });
  if (upload.error) throw upload.error;

  unwrap(await serviceDb.rpc('attach_scan_photo', { p_scan_id: scanId, p_path: path }));
  return getScan(db, scanId);
}
