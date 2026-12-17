import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudOff, ScanLine } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Message } from '@/components/Message';
import { Screen } from '@/components/Screen';
import { SkeletonCards } from '@/components/Skeleton';
import { SyncBanner } from '@/components/SyncBanner';
import { TAB_BAR_HEIGHT } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { ApiError, request } from '@/lib/api';
import { floorLabel, formatDay, formatTime } from '@/lib/format';
import type { QueuedScan } from '@/lib/scan-queue';
import { useSession, useSignedIn } from '@/lib/session';
import { scanQueue, useSync } from '@/lib/sync';
import { useTheme } from '@/lib/theme';
import type { Page, Scan } from '@/lib/types';

const PAGE_SIZE = 20;

/** Scan history in pages. The first page is kept on the phone, so there is something to see offline. */
function useHistory() {
  const { token, user } = useSignedIn();
  const { expire } = useSession();
  const { version } = useSync();
  const [scans, setScans] = useState<Scan[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'refreshing' | 'more'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const page = useRef(0);
  const busy = useRef(false);
  const key = `history:${user.id}`;

  const load = useCallback(
    async (next: number) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const result = await request<Page<Scan>>(`/scans/my?page=${next}&page_size=${PAGE_SIZE}`, { token });
        page.current = next;
        setScans((current) => {
          if (next === 1) return result.items;
          // New scans push older ones to the next page, so the same scan can arrive twice.
          const known = new Set(current.map((scan) => scan.id));
          return [...current, ...result.items.filter((scan) => !known.has(scan.id))];
        });
        setComplete(next * PAGE_SIZE >= result.total);
        setError(null);
        if (next === 1) await AsyncStorage.setItem(key, JSON.stringify(result.items));
      } catch (problem) {
        if (problem instanceof ApiError && problem.statusCode === 401) return await expire();
        setError((problem as Error).message);
      } finally {
        busy.current = false;
        setStatus('ready');
      }
    },
    [token, key, expire],
  );

  useEffect(() => {
    void AsyncStorage.getItem(key).then((saved) => {
      if (saved) setScans((current) => (current.length > 0 ? current : (JSON.parse(saved) as Scan[])));
    });
  }, [key]);

  useEffect(() => void load(1), [load, version]);

  return {
    scans,
    status,
    error,
    refresh() {
      setStatus('refreshing');
      void load(1);
    },
    loadMore() {
      if (complete || error || status !== 'ready' || page.current === 0) return;
      setStatus('more');
      void load(page.current + 1);
    },
  };
}

export default function History() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { queue } = useSync();
  const { scans, status, error, refresh, loadMore } = useHistory();
  // A scan whose photo is still uploading is already in the server's list.
  const stored = new Set(scans.map((scan) => scan.id));
  const waiting = queue.filter((item) => !stored.has(item.scanId) || item.state === 'rejected').toReversed();

  const header = (
    <View style={{ gap: 14 }}>
      <View>
        <Text variant="title">History</Text>
        <Text color="muted">Every room you have confirmed</Text>
      </View>
      <SyncBanner />
      {waiting.map((item) => <WaitingCard key={item.scanId} item={item} />)}
      {error && scans.length > 0 && <Text variant="small" color="muted">Showing what was saved on this phone.</Text>}
    </View>
  );

  const empty =
    status === 'loading' ? (
      <SkeletonCards />
    ) : error ? (
      <Glass>
        <Message icon={CloudOff} title="Your history did not load" text={`${error}. Check your connection, then try again.`}>
          <Button title="Try again" variant="glass" onPress={refresh} />
        </Message>
      </Glass>
    ) : waiting.length > 0 ? undefined : (
      <Glass><Message icon={ScanLine} title="No scans yet" text="Scan a room's QR code and it shows up here." /></Glass>
    );

  return (
    <Screen>
      <FlatList
        overScrollMode="never"
        data={scans}
        keyExtractor={(scan) => scan.id}
        renderItem={({ item, index }) => <ScanCard scan={item} previous={scans[index - 1]} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={status === 'more' ? <ActivityIndicator color={theme.accent} style={{ margin: 16 }} /> : undefined}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={status === 'refreshing'} onRefresh={refresh} tintColor={theme.accent} progressViewOffset={insets.top} />}
        contentContainerStyle={{
          gap: 10, padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 16,
          width: '100%', maxWidth: 600, alignSelf: 'center',
        }}
      />
    </Screen>
  );
}

function ScanCard({ scan, previous }: { scan: Scan; previous?: Scan }) {
  const day = formatDay(scan.scanned_at);
  const startsDay = !previous || formatDay(previous.scanned_at) !== day;
  const tasks = scan.checklist.length;
  const details = [
    scan.room && floorLabel(scan.room.floor),
    formatTime(scan.scanned_at),
    tasks > 0 && `${scan.checklist.filter((item) => item.done).length} of ${tasks} tasks`,
  ].filter(Boolean);

  return (
    <View>
      {startsDay && <Text variant="heading" style={{ marginTop: 14, marginBottom: 10 }}>{day}</Text>}
      <Glass style={styles.card}>
        {scan.photo_url && <Image source={{ uri: scan.photo_url }} accessibilityLabel="Proof photo" style={styles.thumbnail} />}
        <View style={{ flex: 1 }}>
          <Text variant="strong" numberOfLines={1}>{scan.room?.name ?? 'Room'}</Text>
          <Text variant="small" color="muted">{details.join(', ')}</Text>
        </View>
        <Badge kind={scan.timing} />
      </Glass>
    </View>
  );
}

function WaitingCard({ item }: { item: QueuedScan }) {
  const rejected = item.state === 'rejected';
  return (
    <Glass style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1 }}>
          <Text variant="strong" numberOfLines={1}>{item.roomName}</Text>
          <Text variant="small" color="muted">{formatDay(item.scannedAt)}, {formatTime(item.scannedAt)}</Text>
        </View>
        <Badge kind={rejected ? 'rejected' : 'pending'} />
      </View>
      {rejected && (
        <>
          <Text variant="small">{item.problem}</Text>
          <Button title="Remove from this phone" variant="plain" onPress={() => void scanQueue.remove(item.scanId)} />
        </>
      )}
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  thumbnail: { width: 48, height: 48, borderRadius: 12 },
});
