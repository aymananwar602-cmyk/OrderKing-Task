import { formatInZone, RESULT_LABELS, type Proof } from './proof.service.js';

/** Quotes a value, and stops spreadsheets from running text that starts like a formula. */
export function csvCell(value: string | number | null): string {
  if (typeof value === 'number') return String(value);
  const text = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function proofToCsv({ rows, timezone }: Proof): string {
  const header = [
    'Date', 'Room', 'Floor', 'Staff', 'Result', `Scanned at (${timezone})`, `Synced at (${timezone})`,
    'Checklist', 'Photo', 'Scan ID', 'Audit entry', 'Audit hash',
  ];
  const lines = rows.map((row) => [
    row.date,
    row.room,
    row.floor,
    row.staff,
    RESULT_LABELS[row.result],
    row.scanId ? formatInZone(row.at, timezone) : '',
    row.syncedAt ? formatInZone(row.syncedAt, timezone) : '',
    row.checklist.map((item) => `${item.label}: ${item.done ? 'yes' : 'no'}`).join('; '),
    row.scanId ? (row.hasPhoto ? 'yes' : 'no') : '',
    row.scanId,
    row.auditId,
    row.auditHash,
  ]);
  // The byte order mark makes Excel read accented and Arabic names correctly.
  return '\uFEFF' + [header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
