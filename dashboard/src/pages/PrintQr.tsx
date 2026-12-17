import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { QrCode } from '../components/QrCode';
import { Button, buttonClass, LoadError, Skeletons } from '../components/ui';
import { floorLabel } from '../lib/format';
import { useRooms } from '../lib/queries';

/** One A4 sheet per room, to hang beside the door. */
export function PrintQr() {
  const [params] = useSearchParams();
  const id = params.get('room');
  const rooms = useRooms();
  const selected = (rooms.data ?? []).filter((room) => (id ? room.id === id : room.is_active));

  return (
    <div className="mx-auto max-w-[210mm] p-6 print:m-0 print:max-w-none print:p-0">
      <div className="glass sticky top-4 z-10 mb-6 flex items-center justify-between gap-3 rounded-2xl p-3 print:hidden">
        <Link to="/rooms" className={buttonClass('quiet')}><ArrowLeft className="size-4.5" /> Rooms</Link>
        <Button variant="primary" icon={Printer} disabled={selected.length === 0} onClick={() => print()}>
          Print {selected.length === 1 ? 'this sheet' : `${selected.length} sheets`}
        </Button>
      </div>

      {rooms.isPending && <Skeletons count={1} className="h-[60vh]" />}
      {rooms.isError && <div className="glass rounded-3xl"><LoadError error={rooms.error} onRetry={() => void rooms.refetch()} /></div>}

      {selected.map((room) => (
        <article key={room.id} className="mb-6 flex aspect-[210/297] w-full break-after-page flex-col last:break-after-auto items-center justify-center rounded-3xl bg-white p-[8%] text-center text-[#2a1408] shadow-xl print:mb-0 print:aspect-auto print:h-[296mm] print:w-[210mm] print:rounded-none print:shadow-none">
          <h1 className="text-[clamp(2rem,9vw,4.5rem)] leading-none">{room.name}</h1>
          <p className="mt-4 text-2xl text-[#6b4a38]">{floorLabel(room.floor)}</p>
          <div className="my-[7%] w-3/4 rounded-[2.5rem] border-[10px] border-[#e8640f] p-2">
            <QrCode value={room.qr_payload} label={`QR code for ${room.name}`} className="w-full" />
          </div>
          <p className="text-2xl font-semibold">Scan when you enter to clean</p>
          <p className="mt-2 text-lg text-[#6b4a38]">Works without a network connection</p>
        </article>
      ))}
    </div>
  );
}
