import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../src/lib/api';
import { parseRoomQr } from '../src/lib/qr';
import { toTodayRooms } from '../src/lib/rooms';
import { createScanQueue, type QueueDependencies } from '../src/lib/scan-queue';
import type { MyRoom, SyncResult } from '../src/lib/types';

const USER = 'user-1';
const scan = (scanId: string, photoUri: string | null = null, userId = USER) => ({
  scanId, userId, qrToken: 'token', roomId: 'room-1', roomName: 'Kitchen',
  scannedAt: new Date().toISOString(), checklist: [], photoUri,
});

/** A server that stores each scan ID once, like the real one. */
function setup(overrides: Partial<Pick<QueueDependencies, 'sendScans'>> = {}) {
  const disk = new Map<string, string>();
  const stored = new Set<string>();
  const deps = {
    storage: {
      getItem: async (key: string) => disk.get(key) ?? null,
      setItem: async (key: string, value: string) => void disk.set(key, value),
    },
    sendScans: vi.fn(async (_token: string, scans: object[]): Promise<SyncResult[]> =>
      (scans as { scan_id: string }[]).map(({ scan_id }) => {
        const status = stored.has(scan_id) ? ('duplicate' as const) : ('created' as const);
        stored.add(scan_id);
        return { scan_id, status };
      })),
    sendPhoto: vi.fn(async () => {}),
    deletePhoto: vi.fn(),
  };
  return { deps, stored, queue: createScanQueue({ ...deps, ...overrides }) };
}

describe('scan queue', () => {
  it('keeps scans through an app restart while offline, then sends them', async () => {
    const { deps, queue, stored } = setup();
    deps.sendScans.mockRejectedValueOnce(new NetworkError());
    await queue.add(scan('a'));
    expect(await queue.sync('jwt', USER)).toEqual({ synced: 0, sessionEnded: false });
    expect(queue.getItems()).toHaveLength(1);

    const restarted = createScanQueue(deps);
    expect(await restarted.sync('jwt', USER)).toEqual({ synced: 1, sessionEnded: false });
    expect(restarted.getItems()).toEqual([]);
    expect([...stored]).toEqual(['a']);
  });

  it('does not create a second cleaning when the answer of the first try was lost', async () => {
    const { deps, queue, stored } = setup();
    const send = deps.sendScans.getMockImplementation()!;
    deps.sendScans.mockImplementationOnce(async (token, scans) => {
      await send(token, scans); // arrives at the server
      throw new NetworkError(); // but the phone never hears back
    });
    await queue.add(scan('a'));
    await queue.sync('jwt', USER);
    expect(queue.getItems()).toHaveLength(1);
    await queue.sync('jwt', USER);
    expect(queue.getItems()).toEqual([]);
    expect(stored.size).toBe(1);
  });

  it('shares one run between overlapping syncs', async () => {
    const { deps, queue } = setup();
    await queue.add(scan('a'));
    await Promise.all([queue.sync('jwt', USER), queue.sync('jwt', USER), queue.sync('jwt', USER)]);
    expect(deps.sendScans).toHaveBeenCalledTimes(1);
  });

  it('sets a refused scan aside and still sends the others', async () => {
    const { queue } = setup({
      sendScans: async (_token, scans) =>
        (scans as { scan_id: string }[]).map(({ scan_id }) =>
          scan_id === 'bad' ? { scan_id, status: 'rejected', message: 'Replaced code' } : { scan_id, status: 'created' }),
    });
    await queue.add(scan('bad'));
    await queue.add(scan('good'));
    expect((await queue.sync('jwt', USER)).synced).toBe(1);
    expect(queue.getItems()).toMatchObject([{ scanId: 'bad', state: 'rejected', problem: 'Replaced code' }]);
  });

  it('retries a photo without sending the scan again', async () => {
    const { deps, queue } = setup();
    deps.sendPhoto.mockRejectedValueOnce(new NetworkError());
    await queue.add(scan('a', 'file:///a.jpg'));
    await queue.sync('jwt', USER);
    expect(queue.getItems()).toMatchObject([{ state: 'photo' }]);
    expect(deps.deletePhoto).not.toHaveBeenCalled();
    await queue.sync('jwt', USER);
    expect(deps.sendScans).toHaveBeenCalledTimes(1);
    expect(deps.deletePhoto).toHaveBeenCalledWith('file:///a.jpg');
    expect(queue.getItems()).toEqual([]);
  });

  it('keeps everything when the session has ended', async () => {
    const { deps, queue } = setup();
    deps.sendScans.mockRejectedValueOnce(new ApiError(401, 'Expired'));
    await queue.add(scan('a'));
    expect(await queue.sync('jwt', USER)).toEqual({ synced: 0, sessionEnded: true });
    expect(queue.getItems()).toHaveLength(1);
  });

  it("never sends one person's scans with the token of another", async () => {
    const { deps, queue } = setup();
    await queue.add(scan('a', null, 'someone-else'));
    await queue.sync('jwt', USER);
    expect(deps.sendScans).not.toHaveBeenCalled();
  });
});

describe('rooms of today', () => {
  const at = (hour: number) => new Date(2026, 5, 10, hour).toISOString();
  const room = (fields: Partial<MyRoom>): MyRoom => ({
    schedule_id: 's1', room_id: 'room-1', name: 'Kitchen', floor: 1, checklist: [],
    window_start_at: at(8), window_end_at: at(10), status: 'due', scanned_at: null, ...fields,
  });
  const queued = (hour: number) => ({ ...scan('a'), scannedAt: at(hour), state: 'scan' as const, problem: null });

  it('turns due into overdue without the server', () => {
    expect(toTodayRooms([room({})], [], Date.parse(at(9)))[0]?.status).toBe('due');
    expect(toTodayRooms([room({})], [], Date.parse(at(11)))[0]?.status).toBe('overdue');
  });

  it('uses one waiting scan for one planned cleaning', () => {
    const rooms = [room({}), room({ schedule_id: 's2', window_start_at: at(9), window_end_at: at(12) })];
    const result = toTodayRooms(rooms, [queued(9)], Date.parse(at(9)));
    expect(result.map(({ status, pendingSync }) => [status, pendingSync])).toEqual([['done', true], ['due', false]]);
  });

  it('ignores a scan from long before the window', () => {
    expect(toTodayRooms([room({})], [queued(6)], Date.parse(at(9)))[0]?.pendingSync).toBe(false);
  });
});

describe('QR codes', () => {
  const r = '0b8e1a52-8d3c-4f6e-9a77-0c2f8d1e4b5a';
  const t = '7f1d2c3b-4a59-4e68-8877-665544332211';

  it('reads room codes and nothing else', () => {
    expect(parseRoomQr(`cleanplan://scan?r=${r}&t=${t}`)).toEqual({ roomId: r, token: t });
    for (const other of ['https://example.com', t, `cleanplan://scan?r=${r}`, `cleanplan://scan?r=x&t=${t}`]) {
      expect(parseRoomQr(other)).toBeNull();
    }
  });
});
