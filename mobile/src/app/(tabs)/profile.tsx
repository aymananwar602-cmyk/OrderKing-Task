import { CloudUpload, LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { Glass } from '@/components/Glass';
import { Screen } from '@/components/Screen';
import { TAB_BAR_HEIGHT } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { formatTime, plural } from '@/lib/format';
import { useIsOnline } from '@/lib/network';
import { unregisterFromPush } from '@/lib/push';
import { useSession, useSignedIn } from '@/lib/session';
import { useSync } from '@/lib/sync';
import { BRAND, useTheme, useThemeChoice, type ThemeChoice } from '@/lib/theme';

const THEMES: [ThemeChoice, string][] = [['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];

export default function Profile() {
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const { user, token, expiresAt } = useSignedIn();
  const { pending, syncing, syncNow } = useSync();
  const online = useIsOnline();
  const [asking, setAsking] = useState(false);

  async function leave() {
    setAsking(false);
    await unregisterFromPush(token);
    await signOut();
  }

  return (
    <Screen>
      <ScrollView
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 16 }]}
      >
        <View>
          <Text variant="title">{user.name}</Text>
          <Text color="muted">{user.email}</Text>
        </View>

        <Glass style={styles.card}>
          <Row label="Role" value={user.role === 'admin' ? 'Admin' : 'Cleaning staff'} />
          <Row label="Signed in until" value={formatTime(new Date(expiresAt * 1000).toISOString())} />
        </Glass>

        <Glass style={styles.card}>
          <Text variant="heading">Scans on this phone</Text>
          <Text color="muted">
            {pending === 0
              ? 'Everything is synced.'
              : `${plural(pending, 'scan')} pending sync. ${online ? 'Sending happens by itself.' : 'They are sent when you are back online.'}`}
          </Text>
          {pending > 0 && <Button title="Sync now" icon={CloudUpload} variant="glass" busy={syncing} disabled={!online} onPress={() => void syncNow()} />}
        </Glass>

        <Glass style={styles.card}>
          <Text variant="heading">Appearance</Text>
          <ThemePicker />
        </Glass>

        <Button title="Sign out" icon={LogOut} variant="glass" onPress={() => (pending > 0 || !online ? setAsking(true) : void leave())} />
      </ScrollView>

      {asking && (
        <Dialog
          title="Sign out now?"
          text={
            (pending > 0 ? `${plural(pending, 'scan')} will stay on this phone and sync when you sign in here again. ` : '') +
            (online ? '' : 'You need a connection to sign back in.')
          }
          onClose={() => setAsking(false)}
        >
          <Button title="Stay signed in" onPress={() => setAsking(false)} />
          <Button title="Sign out" variant="plain" onPress={() => void leave()} />
        </Dialog>
      )}
    </Screen>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}>
    <Text color="muted">{label}</Text>
    <Text variant="strong">{value}</Text>
  </View>
);

function ThemePicker() {
  const theme = useTheme();
  const { choice, setChoice } = useThemeChoice();
  return (
    <View accessibilityRole="radiogroup" style={[styles.picker, { backgroundColor: theme.field, borderColor: theme.line }]}>
      {THEMES.map(([value, label]) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          accessibilityState={{ checked: choice === value }}
          onPress={() => setChoice(value)}
          style={[styles.option, choice === value && { backgroundColor: BRAND }]}
        >
          <Text variant="label" style={choice === value && { color: '#FFFFFF' }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { padding: 18, gap: 10 },
  picker: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 4 },
  option: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
