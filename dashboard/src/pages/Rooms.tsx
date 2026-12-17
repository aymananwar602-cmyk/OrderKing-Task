import { Building2, CalendarPlus, Pencil, Plus, Printer, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { QrCode } from '../components/QrCode';
import { RegenerateDialog, RoomDialog } from '../components/RoomDialog';
import { ScheduleDialog } from '../components/ScheduleDialog';
import { Button, buttonClass, IconButton, LoadError, Message, PageHeader, Skeletons } from '../components/ui';
import { describeSchedule, floorLabel, plural } from '../lib/format';
import { useRooms } from '../lib/queries';
import type { Room, Schedule } from '../types';

type OpenDialog =
  | { kind: 'room'; room?: Room }
  | { kind: 'regenerate'; room: Room }
  | { kind: 'schedule'; room: Room; schedule?: Schedule };

export function Rooms() {
  const rooms = useRooms();
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const needle = search.trim().toLowerCase();
  const visible = (rooms.data ?? []).filter(
    (room) =>
      room.name.toLowerCase().includes(needle) ||
      room.schedules.some((schedule) => schedule.assignee?.name.toLowerCase().includes(needle)),
  );
  const floors = [...new Set(visible.map((room) => room.floor))];

  return (
    <>
      <PageHeader title="Rooms & schedules" text={rooms.data && `${plural(rooms.data.length, 'room')}, each with its own QR code`}>
        <Link to="/rooms/print" className={buttonClass()}><Printer className="size-4.5" /> Print all QR codes</Link>
        <Button variant="primary" icon={Plus} onClick={() => setDialog({ kind: 'room' })}>Add room</Button>
      </PageHeader>

      <label className="relative mb-6 block max-w-sm">
        <span className="sr-only">Search rooms or staff</span>
        <Search className="pointer-events-none absolute top-3 left-3 size-5 text-muted" />
        <input className="field pl-10!" type="search" placeholder="Search rooms or staff" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>

      {rooms.isPending ? (
        <div className="grid gap-4 xl:grid-cols-2"><Skeletons count={6} className="h-44 rounded-3xl" /></div>
      ) : rooms.isError ? (
        <div className="glass rounded-3xl"><LoadError error={rooms.error} onRetry={() => void rooms.refetch()} /></div>
      ) : visible.length === 0 ? (
        <div className="glass rounded-3xl">
          {needle ? (
            <Message icon={Search} title="No match" text={`No room or person matches “${search}”.`} action={<Button onClick={() => setSearch('')}>Clear search</Button>} />
          ) : (
            <Message icon={Building2} title="No rooms yet" text="Add a room to get its QR code, then give it a schedule." action={<Button variant="primary" onClick={() => setDialog({ kind: 'room' })}>Add room</Button>} />
          )}
        </div>
      ) : (
        floors.map((floor) => (
          <section key={floor} className="mb-8">
            <h2 className="mb-3 text-xl">{floorLabel(floor)}</h2>
            <ul className="grid gap-4 xl:grid-cols-2">
              {visible.filter((room) => room.floor === floor).map((room) => (
                <RoomCard key={room.id} room={room} open={setDialog} />
              ))}
            </ul>
          </section>
        ))
      )}

      {dialog?.kind === 'room' && (
        <RoomDialog room={dialog.room} onClose={close} onAdded={(room) => setDialog({ kind: 'schedule', room })} />
      )}
      {dialog?.kind === 'regenerate' && <RegenerateDialog room={dialog.room} onClose={close} />}
      {dialog?.kind === 'schedule' && <ScheduleDialog room={dialog.room} schedule={dialog.schedule} onClose={close} />}
    </>
  );
}

function RoomCard({ room, open }: { room: Room; open: (dialog: OpenDialog) => void }) {
  return (
    <li className="glass flex gap-5 rounded-3xl p-4 max-sm:flex-col">
      <div className="shrink-0 self-start max-sm:flex max-sm:items-end max-sm:gap-2">
        <QrCode value={room.qr_payload} label={`QR code for ${room.name}`} className={`size-28 rounded-2xl ${room.is_active ? '' : 'opacity-40'}`} />
        <div className="mt-1 flex justify-center">
          <Link to={`/rooms/print?room=${room.id}`} aria-label={`Print QR code for ${room.name}`} title="Print QR code" className="grid size-11 place-items-center rounded-xl text-muted hover:bg-field hover:text-ink">
            <Printer className="size-5" />
          </Link>
          <IconButton icon={RefreshCw} label={`Replace QR code for ${room.name}`} onClick={() => open({ kind: 'regenerate', room })} />
        </div>
      </div>

      <div className="flex min-w-0 grow flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 pt-1.5">
            <h3 className="truncate text-lg" title={room.name}>{room.name}</h3>
            <p className="text-sm text-muted">
              {room.is_active ? plural(room.checklist.length, 'checklist task') : 'Not in use, scans are refused'}
            </p>
          </div>
          <IconButton icon={Pencil} label={`Edit ${room.name}`} onClick={() => open({ kind: 'room', room })} />
        </div>

        <ul className="mt-2 grid gap-1.5">
          {room.schedules.map((schedule) => (
            <li key={schedule.id}>
              <button
                type="button"
                title="Edit schedule"
                onClick={() => open({ kind: 'schedule', room, schedule })}
                className={`w-full rounded-xl border border-line bg-field px-3 py-2 text-left transition-colors hover:border-accent ${schedule.is_active ? '' : 'opacity-65'}`}
              >
                <span className="block font-medium">{describeSchedule(schedule)}</span>
                <span className="block text-sm text-muted">
                  {schedule.assignee?.name}{schedule.is_active ? '' : ' (paused)'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {room.is_active && !room.schedules.some((schedule) => schedule.is_active) && (
          <p className="mt-2 text-sm font-medium text-warn">No active schedule, so staff do not see this room.</p>
        )}
        <div className="mt-auto pt-2">
          <Button variant="quiet" icon={CalendarPlus} className="-ml-3 px-3 text-accent" onClick={() => open({ kind: 'schedule', room })}>Add schedule</Button>
        </div>
      </div>
    </li>
  );
}
