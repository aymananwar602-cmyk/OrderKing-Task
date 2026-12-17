import { Link } from 'react-router';
import { floorLabel, useFormat } from '../lib/format';
import type { RoomState, SummaryRoom } from '../types';

const PANES: Record<RoomState, string> = {
  done: 'pane-done',
  due: 'pane-due',
  overdue: 'pane-overdue',
  idle: 'pane-idle',
};

const LEGEND: [RoomState, string][] = [
  ['done', 'Clean'],
  ['due', 'Still due'],
  ['overdue', 'Overdue'],
  ['idle', 'Nothing planned today'],
];

/** The building itself: one window per room, as clear or as dirty as the room is right now. */
export function Facade({ rooms }: { rooms: SummaryRoom[] }) {
  const { time } = useFormat();
  const floors = [...new Set(rooms.map((room) => room.floor))].sort((a, b) => b - a);

  const describe = (room: SummaryRoom) => {
    if (room.status === 'overdue') return 'Overdue';
    if (room.status === 'due' && room.next_deadline) return `Due by ${time(room.next_deadline)}`;
    if (room.status === 'done' && room.last_scanned_at) return `Clean, ${time(room.last_scanned_at)}`;
    return 'Nothing today';
  };

  return (
    <>
      <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
        {LEGEND.map(([state, label]) => (
          <li key={state} className="flex items-center gap-2">
            <span className={`pane size-5 rounded-sm border-2! after:hidden ${PANES[state]}`} /> {label}
          </li>
        ))}
      </ul>

      <div className="overflow-hidden rounded-t-2xl border-t-8 border-[#eecbab] bg-linear-to-b from-[#fff0e2]/80 to-[#f6dcc5]/70 dark:border-[#6a4530] dark:from-[#351e12]/80 dark:to-[#24120a]/80">
        {floors.map((floor) => (
          <section key={floor} className="border-b-4 border-[#e0b996] p-4 pt-3 last:border-b-8 dark:border-[#6a4530]">
            <h3 className="mb-2 text-sm font-semibold">{floorLabel(floor)}</h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
              {rooms
                .filter((room) => room.floor === floor)
                .map((room) => (
                  <li key={room.id}>
                    <Link to={`/proof?room=${room.id}`} className="group block rounded-lg">
                      <span
                        key={room.status}
                        className={`pane block h-24 rounded-md transition-transform group-hover:-translate-y-1 ${PANES[room.status]} ${room.status === 'done' ? 'animate-squeegee' : ''}`}
                      />
                      <span className="mt-2 line-clamp-2 text-sm leading-tight font-medium">{room.name}</span>
                      <span className={`block text-sm ${room.status === 'overdue' ? 'font-semibold text-bad' : 'text-muted'}`}>
                        {describe(room)}
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
