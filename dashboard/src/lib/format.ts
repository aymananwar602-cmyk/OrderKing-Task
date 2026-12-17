import type { Schedule, Timing } from '../types';
import { useSummary } from './queries';

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const RESULT_LABELS: Record<Timing | 'missed' | 'overdue', string> = {
  on_time: 'On time',
  late: 'Late',
  extra: 'Extra',
  missed: 'Missed',
  overdue: 'Overdue',
};

/** Formats moments in the building's time zone, wherever the admin happens to be. */
export function useFormat() {
  const timeZone = useSummary().data?.timezone;
  const format = (options: Intl.DateTimeFormatOptions) => (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(new Date(iso));
  return {
    time: format({ hour: '2-digit', minute: '2-digit' }),
    dateTime: format({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  };
}

/** Formats a plain YYYY-MM-DD date, which has no time zone. */
export const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(date));

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export function describeSchedule({ frequency, weekday, window_start, window_end }: Schedule) {
  const days = frequency === 'weekly' ? `${WEEKDAYS[weekday ?? 0]}s` : frequency === 'daily' ? 'Every day' : 'Weekdays';
  return `${days}, ${window_start.slice(0, 5)} to ${window_end.slice(0, 5)}`;
}

export const floorLabel = (floor: number) => (floor === 0 ? 'Ground floor' : `Floor ${floor}`);

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
