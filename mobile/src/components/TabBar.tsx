import { BlurView } from 'expo-blur';
import type { Tabs } from 'expo-router';
import { CircleUserRound, DoorOpen, History, ScanLine, type LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSync } from '@/lib/sync';
import { BRAND, GOLD, useTheme } from '@/lib/theme';
import { Text } from './Text';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Rooms', icon: DoorOpen },
  scan: { label: 'Scan', icon: ScanLine },
  history: { label: 'History', icon: History },
  profile: { label: 'Profile', icon: CircleUserRound },
};

/** Space that scrolling screens keep free at the bottom, on top of the safe area. */
export const TAB_BAR_HEIGHT = 92;

export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { pending } = useSync();

  return (
    <View style={[styles.position, { bottom: Math.max(bottom, 12) }]} pointerEvents="box-none">
      <View style={[styles.bar, { borderColor: theme.glassEdge, boxShadow: `0 14px 30px -12px ${theme.shadow}88` }]}>
        {/* Android draws the fill only: blurring live content there costs too many frames. */}
        {Platform.OS !== 'android' && <BlurView intensity={40} tint={theme.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'android' ? theme.solid : theme.bar }]} />

        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const active = state.index === index;
          const isScan = route.name === 'scan';
          const badge = route.name === 'history' && pending > 0 ? pending : 0;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={badge ? `${tab.label}, ${badge} pending sync` : tab.label}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!active && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={styles.tab}
            >
              <View style={[styles.icon, isScan && { backgroundColor: GOLD }, active && !isScan && { backgroundColor: BRAND }]}>
                <tab.icon size={22} color={isScan ? '#2A1408' : active ? '#FFFFFF' : theme.ink} />
                {badge > 0 && (
                  <View style={styles.badge}><Text variant="label" style={styles.badgeText}>{badge}</Text></View>
                )}
              </View>
              <Text variant="label" color={active ? 'accent' : 'muted'} style={{ fontSize: 13, lineHeight: 17 }}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 460, borderRadius: 28, borderWidth: 1, overflow: 'hidden', paddingVertical: 9, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  icon: { width: 52, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, right: 2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: '#96132B', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
});
