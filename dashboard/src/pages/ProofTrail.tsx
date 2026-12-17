import { useMutation } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CircleCheck, FileSpreadsheet, FileText, Image, ScrollText, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ScanDialog } from '../components/ScanDialog';
import { Button, Field, LoadError, Message, PageHeader, ResultBadge, Skeletons } from '../components/ui';
import { api } from '../lib/api';
import { addDays, floorLabel, formatDay, useFormat } from '../lib/format';
import { useChainCheck, useOverdue, useRooms, useScans, useStaff, useSummary } from '../lib/queries';
import type { Scan } from '../types';

const PAGE_SIZE = 15;

export function ProofTrail() {
  const [params, setParams] = useSearchParams();
  const today = useSummary().data?.date ?? new Date().toISOString().slice(0, 10);

  // The filter lives in the address bar, so a filtered view can be bookmarked or shared.
  const filter = {
    room_id: params.get('room') ?? undefined,
    user_id: params.get('staff') ?? undefined,
    from: params.get('from') ?? addDays(today, -6),
    to: params.get('to') ?? today,
  };
  const view = params.get('view') === 'overdue' ? 'overdue' : 'scans';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const set = (key: string, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      return next;
    }, { replace: true });

  const exportProof = useMutation({
    mutationFn: (format: 'pdf' | 'csv') => api.download('/reports/proof', { ...filter, format }),
    onSuccess: (_, format) => toast.success(`${format.toUpperCase()} downloaded`),
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <PageHeader title="Proof trail" text="Every cleaning confirmed by a QR scan, in a log that shows if it was changed.">
        <Button icon={FileSpreadsheet} busy={exportProof.isPending && exportProof.variables === 'csv'} onClick={() => exportProof.mutate('csv')}>Export CSV</Button>
        <Button variant="primary" icon={FileText} busy={exportProof.isPending && exportProof.variables === 'pdf'} onClick={() => exportProof.mutate('pdf')}>Export PDF</Button>
      </PageHeader>

      <ChainStatus />
      <Filters filter={filter} set={set} max={today} />

      <div className="glass rounded-3xl">
        <div role="tablist" className="flex gap-1 border-b border-line p-2">
          {([['scans', 'Scans'], ['overdue', 'Overdue and missed']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => set('view', key === 'scans' ? '' : key)}
              className={`h-11 rounded-2xl px-4 font-medium transition-colors ${view === key ? 'brand-fill' : 'hover:bg-field'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {view === 'scans' ? <ScansTable filter={filter} page={page} setPage={(next) => set('page', String(next))} /> : <OverdueTable filter={filter} />}
      </div>
    </>
  );
}

type Filter = { room_id?: string; user_id?: string; from: string; to: string };

function Filters({ filter, set, max }: { filter: Filter; set: (key: string, value: string) => void; max: string }) {
  const rooms = useRooms();
  const staff = useStaff();
  return (
    <div className="glass my-5 grid gap-4 rounded-3xl p-5 sm:grid-cols-2 xl:grid-cols-4">
      <Field label="Room">
        <select className="field" value={filter.room_id ?? ''} onChange={(e) => set('room', e.target.value)}>
          <option value="">All rooms</option>
          {rooms.data?.map((room) => <option key={room.id} value={room.id}>{room.name} ({floorLabel(room.floor).toLowerCase()})</option>)}
        </select>
      </Field>
      <Field label="Staff">
        <select className="field" value={filter.user_id ?? ''} onChange={(e) => set('staff', e.target.value)}>
          <option value="">Everyone</option>
          {staff.data?.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </Field>
      <Field label="From"><input className="field" type="date" value={filter.from} max={filter.to} onChange={(e) => set('from', e.target.value)} /></Field>
      <Field label="To"><input className="field" type="date" value={filter.to} min={filter.from} max={max} onChange={(e) => set('to', e.target.value)} /></Field>
    </div>
  );
}

function ChainStatus() {
  const chain = useChainCheck();
  if (chain.isPending) return <Skeletons count={1} className="h-19 rounded-3xl" />;
  const ok = chain.data?.valid;
  return (
    <div className="glass flex flex-wrap items-center gap-4 rounded-3xl p-4">
      {ok ? <ShieldCheck className="size-7 text-good" /> : <ShieldAlert className="size-7 text-bad" />}
      <div className="min-w-0 grow basis-60">
        <p className="font-semibold">
          {chain.isError ? 'The audit log could not be checked' : ok ? 'Audit log intact' : 'The audit log was tampered with'}
        </p>
        <p className="text-sm text-muted">
          {chain.isError
            ? chain.error.message
            : ok
              ? `All ${chain.data.checked} entries match their hashes.`
              : `${chain.data.broken_at ? `Entry #${chain.data.broken_at}: ` : ''}${chain.data.problem}.`}
        </p>
      </div>
      <Button
        icon={ShieldCheck}
        busy={chain.isFetching}
        onClick={async () => {
          const result = await chain.refetch();
          if (result.data?.valid) toast.success(`${result.data.checked} entries checked, all intact`);
          else toast.error(result.error?.message ?? 'The audit log does not match its hashes');
        }}
      >
        Verify again
      </Button>
    </div>
  );
}

const Table = ({ columns, children }: { columns: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-3xl text-left">
      <thead>
        <tr className="border-b border-line text-sm text-muted">
          {columns.map((column) => <th key={column} className="px-5 py-3 font-medium whitespace-nowrap">{column}</th>)}
        </tr>
      </thead>
      <tbody className="[&_td]:px-5 [&_td]:py-3 [&_tr]:border-b [&_tr]:border-line [&_tr:last-child]:border-0">{children}</tbody>
    </table>
  </div>
);

const TableSkeleton = () => <div className="grid gap-3 p-5"><Skeletons count={8} className="h-10" /></div>;

function ScansTable({ filter, page, setPage }: { filter: Filter; page: number; setPage: (page: number) => void }) {
  const scans = useScans({ ...filter, page, page_size: PAGE_SIZE });
  const { dateTime } = useFormat();
  const [open, setOpen] = useState<Scan | null>(null);

  if (scans.isPending) return <TableSkeleton />;
  if (scans.isError) return <LoadError error={scans.error} onRetry={() => void scans.refetch()} />;
  const { items, total } = scans.data;
  if (items.length === 0) return <Message icon={ScrollText} title="No scans here" text="Nothing was scanned for this filter. Try a longer period or another room." />;

  const last = Math.ceil(total / PAGE_SIZE);
  return (
    <>
      <Table columns={['Scanned', 'Room', 'Staff', 'Result', 'Checklist', 'Photo', 'Audit entry']}>
        {items.map((scan) => (
          <tr key={scan.id} onClick={() => setOpen(scan)} className="cursor-pointer transition-colors hover:bg-field">
            <td className="whitespace-nowrap">
              <button type="button" className="rounded font-medium">{dateTime(scan.scanned_at)}</button>
            </td>
            <td>{scan.room?.name}</td>
            <td className="whitespace-nowrap">{scan.staff?.name}</td>
            <td><ResultBadge result={scan.timing} /></td>
            <td className="whitespace-nowrap">{scan.checklist.length ? `${scan.checklist.filter((item) => item.done).length} of ${scan.checklist.length}` : 'None'}</td>
            <td>{scan.photo_url ? <Image aria-label="Has a photo" className="size-5 text-accent" /> : <span className="text-muted">No</span>}</td>
            <td className="text-sm whitespace-nowrap text-muted" title={scan.audit?.hash}>
              {scan.audit && `#${scan.audit.id}, ${scan.audit.hash.slice(0, 10)}`}
            </td>
          </tr>
        ))}
      </Table>
      <div className="flex items-center justify-between gap-3 border-t border-line p-3 pl-5 text-sm text-muted">
        <span>{(page - 1) * PAGE_SIZE + 1} to {(page - 1) * PAGE_SIZE + items.length} of {total}</span>
        <span className="flex gap-2">
          <Button icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
          <Button disabled={page >= last} onClick={() => setPage(page + 1)}>Older <ChevronRight className="size-4.5" /></Button>
        </span>
      </div>
      {open && <ScanDialog scan={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function OverdueTable({ filter }: { filter: Filter }) {
  const overdue = useOverdue({ ...filter });
  const { time } = useFormat();
  if (overdue.isPending) return <TableSkeleton />;
  if (overdue.isError) return <LoadError error={overdue.error} onRetry={() => void overdue.refetch()} />;
  if (overdue.data.length === 0) return <Message icon={CircleCheck} title="Nothing missed" text="Every planned cleaning in this period was done." />;
  return (
    <Table columns={['Day', 'Planned window', 'Room', 'Assigned to', 'Status']}>
      {overdue.data.map((item) => (
        <tr key={item.schedule_id + item.due_date}>
          <td className="font-medium whitespace-nowrap">{formatDay(item.due_date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
          <td className="whitespace-nowrap">{time(item.window_start_at)} to {time(item.window_end_at)}</td>
          <td>{item.room_name} <span className="text-sm text-muted">({floorLabel(item.floor).toLowerCase()})</span></td>
          <td className="whitespace-nowrap">{item.assigned_name}</td>
          <td><ResultBadge result={item.status} /></td>
        </tr>
      ))}
    </Table>
  );
}
