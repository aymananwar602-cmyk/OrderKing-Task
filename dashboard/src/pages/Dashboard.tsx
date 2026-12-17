import { Building2, ScanLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Facade } from '../components/Facade';
import { buttonClass, LoadError, Message, PageHeader, ResultBadge, Skeletons } from '../components/ui';
import { WeekChart } from '../components/WeekChart';
import { formatDay, plural, useFormat } from '../lib/format';
import { useLiveScans } from '../lib/live';
import { useScans, useSummary } from '../lib/queries';
import type { Summary } from '../types';

export function Dashboard() {
  const summary = useSummary();
  const live = useLiveScans();

  if (summary.isError) {
    return <div className="glass rounded-3xl"><LoadError error={summary.error} onRetry={() => void summary.refetch()} /></div>;
  }
  const data = summary.data;

  return (
    <>
      <PageHeader
        title={data ? formatDay(data.date, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Today'}
        text={data && headline(data)}
      />

      <div className="grid gap-5 md:grid-cols-3">
        {data ? <Kpis data={data} /> : <Skeletons count={3} className="h-36 rounded-3xl" />}
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="glass rounded-3xl p-5 sm:p-6">
          <h2 className="mb-3 text-xl">The building right now</h2>
          {!data ? (
            <Skeletons count={1} className="h-96" />
          ) : data.rooms.length === 0 ? (
            <Message icon={Building2} title="No rooms yet" text="Add the first room and print its QR code." action={<Link to="/rooms" className={buttonClass('primary')}>Add rooms</Link>} />
          ) : (
            <Facade rooms={data.rooms} />
          )}
        </section>

        <div className="grid gap-5 md:max-xl:grid-cols-2">
          <LiveFeed live={live} />
          <section className="glass rounded-3xl p-5 sm:p-6">
            <h2 className="mb-4 text-xl">Last 7 days</h2>
            {data ? <WeekChart week={data.week} /> : <Skeletons count={1} className="h-52" />}
          </section>
        </div>
      </div>
    </>
  );
}

function headline({ planned_today, planned_done_today, overdue_today }: Summary) {
  if (planned_today === 0) return 'No cleanings are planned today.';
  if (planned_done_today === planned_today) return 'Every planned cleaning is done.';
  if (overdue_today > 0) return `${plural(overdue_today, 'cleaning')} past ${overdue_today === 1 ? 'its' : 'their'} window.`;
  return 'Everything is on schedule so far.';
}

function Kpis({ data }: { data: Summary }) {
  const overdueRooms = data.rooms.filter((room) => room.status === 'overdue').map((room) => room.name);
  return (
    <>
      <Kpi label="Cleanings today" value={data.cleanings_today}>
        <span
          role="progressbar"
          aria-label="Planned cleanings done"
          aria-valuenow={data.planned_done_today}
          aria-valuemax={data.planned_today}
          className="mb-2 block h-2 overflow-hidden rounded-full bg-line"
        >
          <span className="block h-full rounded-full bg-done" style={{ width: `${(data.planned_done_today / Math.max(1, data.planned_today)) * 100}%` }} />
        </span>
        {data.planned_done_today} of {data.planned_today} planned are done
      </Kpi>
      <Kpi label="Overdue rooms" value={overdueRooms.length} alert={overdueRooms.length > 0}>
        <span className="block truncate" title={overdueRooms.join(', ')}>{overdueRooms.join(', ') || 'None right now'}</span>
        <Link to="/proof?view=overdue" className="font-medium text-accent hover:underline">
          {plural(data.missed_week, 'cleaning')} missed in the last 6 days
        </Link>
      </Kpi>
      <Kpi label="Staff on duty" value={data.staff_on_duty}>
        {data.staff_active_today} have scanned a room today
      </Kpi>
    </>
  );
}

const Kpi = ({ label, value, alert, children }: { label: string; value: number; alert?: boolean; children: ReactNode }) => (
  <section className="glass rounded-3xl p-5">
    <h2 className="font-sans text-[15px] font-medium text-muted">{label}</h2>
    <p className={`mt-1 mb-3 font-display text-5xl leading-none font-semibold tabular-nums ${alert ? 'text-bad' : ''}`}>{value}</p>
    <div className="text-sm text-muted">{children}</div>
  </section>
);

function LiveFeed({ live }: { live: boolean }) {
  const scans = useScans({ page_size: 6 });
  const { time, dateTime } = useFormat();
  const today = useSummary().data?.date;

  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="text-xl">Latest scans</h2>
        <span className="flex items-center gap-2 text-sm text-muted">
          <span className={`size-2 rounded-full ${live ? 'bg-[#2f9e58]' : 'bg-muted'}`} />
          {live ? 'Live' : 'Every 30 seconds'}
        </span>
      </div>
      {scans.isPending ? (
        <div className="grid gap-3"><Skeletons count={6} className="h-10" /></div>
      ) : scans.isError ? (
        <LoadError error={scans.error} onRetry={() => void scans.refetch()} />
      ) : scans.data.items.length === 0 ? (
        <Message icon={ScanLine} title="No scans yet" text="Confirmed cleanings show up here as they happen." />
      ) : (
        <ol className="grid gap-3.5">
          {scans.data.items.map((scan) => (
            <li key={scan.id} className="animate-squeegee flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{scan.room?.name}</p>
                <p className="truncate text-sm text-muted">
                  {scan.staff?.name}, {scan.scan_date === today ? time(scan.scanned_at) : dateTime(scan.scanned_at)}
                </p>
              </div>
              <ResultBadge result={scan.timing} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
