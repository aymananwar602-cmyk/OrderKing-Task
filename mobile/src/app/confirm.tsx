import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { Camera, Check, Info, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Pane } from '@/components/Pane';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { keepPhoto } from '@/lib/files';
import { floorLabel, formatTime } from '@/lib/format';
import { countsFor } from '@/lib/rooms';
import { useSignedIn } from '@/lib/session';
import { scanQueue } from '@/lib/sync';
import { BRAND, useTheme } from '@/lib/theme';
import { useToday } from '@/lib/today';

export default function Confirm() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useSignedIn();
  const { rooms } = useToday();
  const { roomId, token, scannedAt } = useLocalSearchParams<{ roomId: string; token: string; scannedAt: string }>();

  const planned = rooms.filter((room) => room.room_id === roomId);
  const room = planned.find((item) => item.status !== 'done') ?? planned[0];
  const open = planned.filter((item) => item.status !== 'done');
  const notice = !room
    ? 'This room is not on your list today. You can still confirm it, for example when you cover for a colleague.'
    : open.length === 0
      ? 'This room is already clean today. Another scan is recorded as an extra cleaning.'
      : !open.some((item) => countsFor(item, scannedAt))
        ? `You are early: this room is planned from ${formatTime(room.window_start_at)}. This scan is recorded as an extra cleaning, and the planned one stays due.`
        : null;

  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (label: string) =>
    setChecked((current) => {
      const next = new Set(current);
      if (!next.delete(label)) next.add(label);
      return next;
    });

  async function takePhoto() {
    setError(null);
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      setError('Allow camera access in your settings to add a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5, exif: false });
    if (!result.canceled && result.assets[0]) setPhoto(result.assets[0].uri);
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    const scanId = randomUUID();
    try {
      await scanQueue.add({
        scanId,
        userId: user.id,
        qrToken: token,
        roomId,
        roomName: room?.name ?? 'Other room',
        scannedAt,
        checklist: (room?.checklist ?? []).map((label) => ({ label, done: checked.has(label) })),
        photoUri: photo && (await keepPhoto(photo, scanId)),
      });
      router.replace({ pathname: '/done', params: { scanId, roomName: room?.name ?? 'Room' } });
    } catch {
      setError('The scan could not be saved on this phone. Free up some storage, then try again.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView bounces={false} overScrollMode="never" contentContainerStyle={[styles.content, { paddingTop: insets.top + 24 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Pane status={room?.status ?? 'due'} size={76} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{room?.name ?? 'Room scanned'}</Text>
            <Text color="muted">{room ? `${floorLabel(room.floor)}, scanned at ${formatTime(scannedAt)}` : `Scanned at ${formatTime(scannedAt)}`}</Text>
          </View>
        </View>

        {notice && (
          <Glass style={{ padding: 16, flexDirection: 'row', gap: 12 }}>
            <Info size={22} color={theme.warn} />
            <Text variant="label" style={{ flex: 1 }}>{notice}</Text>
          </Glass>
        )}

        {room && room.checklist.length > 0 && (
          <Glass style={{ paddingVertical: 8 }}>
            <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 }}>
              <Text variant="heading">Checklist</Text>
              <Text variant="small" color="muted">Optional. Tick what you have done.</Text>
            </View>
            {room.checklist.map((label) => {
              const done = checked.has(label);
              return (
                <Pressable key={label} accessibilityRole="checkbox" accessibilityState={{ checked: done }} onPress={() => toggle(label)} style={styles.task}>
                  <View style={[styles.box, { borderColor: done ? BRAND : theme.muted, backgroundColor: done ? BRAND : 'transparent' }]}>
                    {done && <Check size={18} strokeWidth={3} color="#FFFFFF" />}
                  </View>
                  <Text style={{ flex: 1 }}>{label}</Text>
                </Pressable>
              );
            })}
          </Glass>
        )}

        <Glass style={{ padding: 18, gap: 14 }}>
          <View>
            <Text variant="heading">Photo</Text>
            <Text variant="small" color="muted">Optional. Only you and your admins can see it.</Text>
          </View>
          {photo && <Image source={{ uri: photo }} accessibilityLabel="Photo of the cleaned room" style={styles.photo} />}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button title={photo ? 'Take again' : 'Take photo'} icon={Camera} variant="glass" onPress={takePhoto} />
            </View>
            {photo && <Button title="Remove" icon={Trash2} variant="plain" onPress={() => setPhoto(null)} />}
          </View>
        </Glass>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {error && <Text variant="small" color="bad" accessibilityLiveRegion="polite">{error}</Text>}
        <Button title="Confirm cleaning" busy={busy} onPress={confirm} />
        <Button title="Cancel" variant="plain" disabled={busy} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  task: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 18, paddingVertical: 8 },
  box: { width: 28, height: 28, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 4, width: '100%', maxWidth: 600, alignSelf: 'center' },
});
