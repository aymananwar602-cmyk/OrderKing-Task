import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useRoomChange } from '../lib/queries';
import type { Room } from '../types';
import { Button, Dialog, Field } from './ui';

interface Props {
  room?: Room;
  onClose: () => void;
  /** Called with a newly added room, so the caller can go on to its schedule. */
  onAdded: (room: Room) => void;
}

export function RoomDialog({ room, onClose, onAdded }: Props) {
  const [name, setName] = useState(room?.name ?? '');
  const [floor, setFloor] = useState(String(room?.floor ?? 1));
  const [checklist, setChecklist] = useState(room?.checklist.join('\n') ?? 'Surfaces wiped\nFloor cleaned\nBins emptied');
  const [active, setActive] = useState(room?.is_active ?? true);

  const save = useRoomChange(
    (body: object) => (room ? api.patch<Room>(`/rooms/${room.id}`, body) : api.post<Room>('/rooms', body)),
    room ? 'Room saved' : 'Room added. Now choose who cleans it and when.',
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const items = checklist.split('\n').map((line) => line.trim()).filter(Boolean);
    save.mutate(
      { name, floor: Number(floor), checklist: items, ...(room && { is_active: active }) },
      { onSuccess: (saved) => (room ? onClose() : onAdded(saved)) },
    );
  }

  return (
    <Dialog title={room ? `Edit ${room.name}` : 'Add a room'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="Name"><input className="field" required maxLength={80} autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Floor"><input className="field" type="number" min={-5} max={200} required value={floor} onChange={(e) => setFloor(e.target.value)} /></Field>
        </div>
        <Field label="Checklist" hint="One task per line. Staff can tick these off after scanning.">
          <textarea className="field h-32 resize-y py-2.5" value={checklist} onChange={(e) => setChecklist(e.target.value)} />
        </Field>
        {room && (
          <label className="flex items-center gap-3">
            <input type="checkbox" className="size-5 accent-brand" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>In use <span className="text-sm text-muted">(when off, scans of this room are refused)</span></span>
          </label>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>{room ? 'Save room' : 'Add room'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function RegenerateDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const replace = useRoomChange(() => api.patch(`/rooms/${room.id}`, { regenerate_qr: true }), 'QR code replaced. Print the new one.');
  return (
    <Dialog title="Replace this QR code?" onClose={onClose}>
      <p className="text-muted">
        The code that now hangs in {room.name} stops working at once. Scans still waiting on an offline phone will be
        refused. Print the new code and put it up before the next cleaning.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>Keep current code</Button>
        <Button variant="danger" busy={replace.isPending} onClick={() => replace.mutate(undefined, { onSuccess: onClose })}>Replace code</Button>
      </div>
    </Dialog>
  );
}
