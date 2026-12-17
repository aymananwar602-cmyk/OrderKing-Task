import { formatDay } from '../lib/format';
import type { Summary } from '../types';

export function WeekChart({ week }: { week: Summary['week'] }) {
  const max = Math.max(1, ...week.map((day) => day.done + day.missed));
  return (
    <>
      <ul className="flex h-44 items-end gap-3" aria-label="Planned cleanings per day">
        {week.map(({ date, done, missed }, index) => {
          const isToday = index === week.length - 1;
          const label = `${formatDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${done} done, ${missed} not done`;
          return (
            <li key={date} title={label} aria-label={label} className="flex h-full min-w-0 grow basis-0 flex-col items-center justify-end">
              {missed > 0 && <span className="text-sm font-semibold text-bad">{missed}</span>}
              <span className="mb-1 text-sm font-medium text-muted">{done}</span>
              <span className="flex w-full max-w-12 flex-col justify-end gap-0.5" style={{ height: `${((done + missed) / max) * 62}%` }}>
                {missed > 0 && <span className="min-h-1.5 rounded-t-md bg-missed dark:bg-[#d2566c]" style={{ flexGrow: missed }} />}
                <span className={`bg-done ${missed ? '' : 'rounded-t-md'}`} style={{ flexGrow: done }} />
              </span>
              <span className={`mt-2 text-sm ${isToday ? 'font-semibold' : 'text-muted'}`}>
                {isToday ? 'Today' : formatDay(date, { weekday: 'short' })}
              </span>
            </li>
          );
        })}
      </ul>
      <ul className="mt-4 flex gap-5 text-sm text-muted">
        <li className="flex items-center gap-2"><span className="size-3 rounded-sm bg-done" /> Done</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-sm bg-missed dark:bg-[#d2566c]" /> Window closed, not done</li>
      </ul>
    </>
  );
}
