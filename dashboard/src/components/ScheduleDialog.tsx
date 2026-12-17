import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { WEEKDAYS } from '../lib/format';
import { useRoomChange, useStaff } from '../lib/queries';
import type { Frequency, Room, Schedule } from '../types';
import { Button, Dialog, Field } from './ui';

export function ScheduleDialog({ room, schedule, onClose }: { room: Room; schedule?: Schedule; onClose: () => void }) {
  const staff = useStaff();
  const [assignedTo, setAssignedTo] = useState(schedule?.assigned_to ?? '');
  const [frequency, setFrequency] = useState<Frequency>(schedule?.frequency ?? 'daily');
  const [weekday, setWeekday] = useState(schedule?.weekday ?? 1);
  const [start, setStart] = useState(schedule?.window_start.slice(0, 5) ?? '08:00');
  const [end, setEnd] = useState(schedule?.window_end.slice(0, 5) ?? '10:00');
  const windowError = end <= start ? 'The window must end after it starts.' : '';

  const save = useRoomChange(
    (body: object) => (schedule ? api.patch(`/schedules/${schedule.id}`, body) : api.post(`/rooms/${room.id}/schedules`, body)),
    schedule ? 'Schedule saved' : 'Schedule added',
  );
  const toggle = useRoomChange(
    (is_active: boolean) => api.patch(`/schedules/${schedule?.id}`, { is_active }),
    schedule?.is_active ? 'Schedule paused' : 'Schedule resumed',
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (windowError) return;
    save.mutate(
      { assigned_to: assignedTo, frequency, weekday: frequency === 'weekly' ? weekday : null, window_start: start, window_end: end },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog title={schedule ? `Edit schedule for ${room.name}` : `Schedule ${room.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Assigned to" hint={staff.data?.length === 0 ? 'No staff yet. People appear here after they register in the mobile app.' : undefined}>
          <select className="field" required value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
            <option value="" disabled>{staff.isPending ? 'Loading staff' : 'Choose a person'}</option>
            {staff.data?.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Repeats">
            <select className="field" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              <option value="daily">Every day</option>
              <option value="weekdays">Monday to Friday</option>
              <option value="weekly">Once a week</option>
            </select>
          </Field>
          {frequency === 'weekly' && (
            <Field label="On">
              <select className="field" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                {WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
              </select>
            </Field>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><input className="field" type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="To"><input className="field" type="time" required value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        {windowError && <p role="alert" className="text-sm font-medium text-bad">{windowError}</p>}
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          {schedule && (
            <Button className="mr-auto" busy={toggle.isPending} onClick={() => toggle.mutate(!schedule.is_active, { onSuccess: onClose })}>
              {schedule.is_active ? 'Pause schedule' : 'Resume schedule'}
            </Button>
          )}
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>{schedule ? 'Save schedule' : 'Add schedule'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
