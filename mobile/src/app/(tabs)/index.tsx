import { router } from 'expo-router';
import { CalendarCheck, CloudOff, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Message } from '@/components/Message';
import { Pane } from '@/components/Pane';
import { Screen } from '@/components/Screen';
import { SkeletonCards } from '@/components/Skeleton';
import { SyncBanner } from '@/components/SyncBanner';
import { TAB_BAR_HEIGHT } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { floorLabel, formatDate, formatDay, formatTime } from '@/lib/format';
import { isSameDay, type TodayRoom } from '@/lib/rooms';
import { BRAND, useTheme } from '@/lib/theme';
import { useToday } from '@/lib/today';
import type { RoomStatus } from '@/lib/types';

const STATUS_FILTERS: [RoomStatus | 'all', string][] = [
  ['all', 'All'],
  ['due', 'Due'],
  ['overdue', 'Overdue'],
  ['done', 'Done'],
];

export default function Rooms() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { rooms, loading, refreshing, error, savedAt, refresh } = useToday();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<RoomStatus | 'all'>('all');
  const [floor, setFloor] = useState<number | null>(null);

  const floors = [...new Set(rooms.map((room) => room.floor))].sort((a, b) => a - b);
  const needle = search.trim().toLowerCase();
  const onThisFloor = rooms.filter(
    (room) => (floor === null || room.floor === floor) && room.name.toLowerCase().includes(needle),
  );
  const visible = onThisFloor.filter((room) => status === 'all' || room.status === status);
  const done = rooms.filter((room) => room.status === 'done').length;
  const fromAnotherDay = savedAt !== null && !isSameDay(savedAt, Date.now());

  const clearFilters = () => {
    setSearch('');
    setStatus('all');
    setFloor(null);
  };

  const header = (
    <View style={{ gap: 16, marginBottom: 4 }}>
      <View>
        <Text variant="title">Today's rooms</Text>
        <Text color="muted">{formatDate(Date.now())}</Text>
      </View>

      <SyncBanner />
      {fromAnotherDay && (
        <Text variant="small" color="warn">This list is from {formatDay(new Date(savedAt).toISOString()).toLowerCase()}. It updates when you are online.</Text>
      )}

      {rooms.length > 0 && (
        <>
          <Glass accessibilityLabel={`${done} of ${rooms.length} rooms are clean`} style={styles.progress}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {rooms.map((room) => <Pane key={room.schedule_id} status={room.status} size={38} />)}
            </View>
            <Text variant="strong">
              {done === rooms.length ? 'Every room is clean. Well done.' : `${done} of ${rooms.length} clean`}
            </Text>
          </Glass>

          <TextField label="Search rooms" kind="search" value={search} onChangeText={setSearch} returnKeyType="search" />

          <View style={{ gap: 10 }}>
            <Chips>
              {STATUS_FILTERS.map(([value, label]) => {
                const count = value === 'all' ? onThisFloor.length : onThisFloor.filter((room) => room.status === value).length;
                return <Chip key={value} label={`${label} ${count}`} selected={status === value} onPress={() => setStatus(value)} />;
              })}
            </Chips>
            {floors.length > 1 && (
              <Chips>
                <Chip label="All floors" selected={floor === null} onPress={() => setFloor(null)} />
                {floors.map((value) => <Chip key={value} label={floorLabel(value)} selected={floor === value} onPress={() => setFloor(value)} />)}
              </Chips>
            )}
          </View>
        </>
      )}
    </View>
  );

  const empty = loading ? (
    <SkeletonCards />
  ) : rooms.length > 0 ? (
    <Glass>
      <Message icon={SearchX} title="No room matches" text="Try another name, status or floor.">
        <Button title="Show all rooms" variant="glass" onPress={clearFilters} />
      </Message>
    </Glass>
  ) : error ? (
    <Glass>
      <Message icon={CloudOff} title="Your rooms did not load" text={`${error}. Check your connection, then try again.`}>
        <Button title="Try again" variant="glass" busy={refreshing} onPress={refresh} />
      </Message>
    </Glass>
  ) : (
    <Glass>
      <Message icon={CalendarCheck} title="Nothing planned today" text="Rooms appear here when your admin assigns them to you. Pull down to check again." />
    </Glass>
  );

  return (
    <Screen>
      <FlatList
        overScrollMode="never"
        data={visible}
        keyExtractor={(room) => room.schedule_id}
        renderItem={({ item }) => <RoomCard room={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.accent} progressViewOffset={insets.top} />}
        contentContainerStyle={{
          gap: 12, padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 16,
          width: '100%', maxWidth: 600, alignSelf: 'center',
        }}
      />
    </Screen>
  );
}

function RoomCard({ room }: { room: TodayRoom }) {
  const time =
    room.status === 'done' && room.scanned_at
      ? `Scanned at ${formatTime(room.scanned_at)}`
      : `${formatTime(room.window_start_at)} to ${formatTime(room.window_end_at)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={room.status === 'done' ? undefined : 'Opens the scanner'}
      disabled={room.status === 'done'}
      onPress={() => router.navigate('/scan')}
      style={({ pressed }) => pressed && { opacity: 0.8 }}
    >
      <Glass style={styles.card}>
        <Pane status={room.status} size={58} />
        <View style={{ flex: 1, gap: 1 }}>
          <Text variant="strong" numberOfLines={1}>{room.name}</Text>
          <Text variant="small" color="muted">{floorLabel(room.floor)}</Text>
          <Text variant="small" color="muted">{time}</Text>
        </View>
        <Badge kind={room.pendingSync ? 'pending' : room.status} />
      </Glass>
    </Pressable>
  );
}

const Chips = ({ children }: { children: React.ReactNode }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
);

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? BRAND : theme.glass, borderColor: selected ? BRAND : theme.glassEdge }]}
    >
      <Text variant="label" style={selected && { color: '#FFFFFF' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progress: { padding: 16, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  chip: { height: 44, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
});
