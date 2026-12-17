import { Check, X } from 'lucide-react';
import { floorLabel, useFormat } from '../lib/format';
import type { Scan } from '../types';
import { Dialog, ResultBadge } from './ui';

export function ScanDialog({ scan, onClose }: { scan: Scan; onClose: () => void }) {
  const { dateTime } = useFormat();
  const wasOffline = Date.parse(scan.synced_at) - Date.parse(scan.scanned_at) > 60_000;
  return (
    <Dialog title={scan.room?.name ?? 'Scan'} onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 [&_dt]:text-muted">
        <dt>Result</dt><dd><ResultBadge result={scan.timing} /></dd>
        <dt>Floor</dt><dd>{scan.room && floorLabel(scan.room.floor)}</dd>
        <dt>Cleaned by</dt><dd>{scan.staff?.name}</dd>
        <dt>Scanned</dt><dd>{dateTime(scan.scanned_at)}</dd>
        <dt>Synced</dt><dd>{dateTime(scan.synced_at)}{wasOffline && <span className="text-muted"> (the phone was offline)</span>}</dd>
        <dt>Audit hash</dt><dd className="min-w-0 text-sm break-all">{scan.audit?.hash}</dd>
      </dl>
      {scan.checklist.length > 0 && (
        <ul className="mt-5 grid gap-2 border-t border-line pt-5">
          {scan.checklist.map((item) => (
            <li key={item.label} className="flex items-center gap-2.5">
              {item.done ? <Check aria-label="Done" className="size-5 text-good" /> : <X aria-label="Not done" className="size-5 text-bad" />}
              {item.label}
            </li>
          ))}
        </ul>
      )}
      {scan.photo_url && <img src={scan.photo_url} alt={`Proof photo of ${scan.room?.name}`} className="mt-5 max-h-80 w-full rounded-2xl object-cover" />}
    </Dialog>
  );
}
