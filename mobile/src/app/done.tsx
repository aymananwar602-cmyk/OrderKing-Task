import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Pane } from '@/components/Pane';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useSync } from '@/lib/sync';
import { GOLD } from '@/lib/theme';

const SIZE = 190;

export default function Done() {
  const insets = useSafeAreaInsets();
  const { scanId, roomName } = useLocalSearchParams<{ scanId: string; roomName: string }>();
  const { queue } = useSync();
  const item = queue.find((scan) => scan.scanId === scanId);

  const state = !item || item.state === 'photo' ? 'confirmed' : item.state === 'rejected' ? 'rejected' : 'saved';
  const copy = {
    confirmed: { title: `${roomName} is clean`, text: item ? 'Confirmed. The photo is still uploading.' : 'Confirmed and stored in the proof trail.' },
    saved: { title: `${roomName} is clean`, text: 'Saved on this phone. It is sent by itself as soon as there is a connection.' },
    rejected: { title: 'This scan was not accepted', text: item?.problem ?? '' },
  }[state];

  return (
    <Screen>
      <View style={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 28 }}>
          {state === 'rejected' ? <Pane status="overdue" size={SIZE} /> : <WipedWindow />}
          <Glass accessibilityLiveRegion="polite" style={styles.card}>
            <Text variant="title" style={{ textAlign: 'center' }}>{copy.title}</Text>
            <Text color="muted" style={{ textAlign: 'center' }}>{copy.text}</Text>
            {state === 'saved' && <View style={{ marginTop: 8 }}><Badge kind="pending" /></View>}
          </Glass>
        </View>
        <View style={{ gap: 4 }}>
          <Button title="Scan next room" onPress={() => router.dismissTo('/scan')} />
          <Button title="Back to rooms" variant="plain" onPress={() => router.dismissTo('/')} />
        </View>
      </View>
    </Screen>
  );
}

/** A squeegee crosses the foggy window and leaves it clear. */
function WipedWindow() {
  const still = useReducedMotion();
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) progress.value = withDelay(250, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) }));
  }, [still, progress]);

  const clear = useAnimatedStyle(() => ({ width: progress.value * SIZE }));
  const blade = useAnimatedStyle(() => ({
    opacity: progress.value === 0 || progress.value === 1 ? 0 : 1,
    transform: [{ translateX: progress.value * SIZE - 5 }],
  }));

  return (
    <View style={{ width: SIZE, height: SIZE }}>
      <Pane status="due" size={SIZE} />
      <Animated.View style={[styles.clear, clear]}><Pane status="done" size={SIZE} /></Animated.View>
      <Animated.View style={[styles.blade, blade]} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { padding: 24, alignItems: 'center', gap: 6, width: '100%' },
  clear: { position: 'absolute', left: 0, top: 0, height: SIZE, overflow: 'hidden' },
  blade: { position: 'absolute', top: -8, width: 10, height: SIZE + 16, borderRadius: 5, backgroundColor: GOLD },
});
