import { CloudOff, CloudUpload } from 'lucide-react-native';
import { View } from 'react-native';
import { plural } from '@/lib/format';
import { useIsOnline } from '@/lib/network';
import { useSync } from '@/lib/sync';
import { useTheme } from '@/lib/theme';
import { Glass } from './Glass';
import { Text } from './Text';

/** Says what happens to scans while the phone is offline or still sending. */
export function SyncBanner() {
  const theme = useTheme();
  const online = useIsOnline();
  const { pending, syncing } = useSync();
  if (online && pending === 0) return null;

  const Icon = online ? CloudUpload : CloudOff;
  const title = !online ? 'You are offline' : syncing ? 'Sending your scans' : 'Waiting for the server';
  const text =
    pending > 0
      ? `${plural(pending, 'scan')} saved on this phone, pending sync`
      : 'Keep scanning. Your scans are saved and sent later.';

  return (
    <Glass accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <Icon size={24} color={theme.warn} />
      <View style={{ flex: 1 }}>
        <Text variant="strong">{title}</Text>
        <Text variant="small" color="muted">{text}</Text>
      </View>
    </Glass>
  );
}
