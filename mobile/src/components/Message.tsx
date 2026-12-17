import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

/** Empty and error states: what happened, and what to do about it. */
export function Message({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 28, gap: 6 }}>
      <Icon size={40} strokeWidth={1.6} color={theme.accent} />
      <Text variant="heading" style={{ textAlign: 'center', marginTop: 8 }}>{title}</Text>
      <Text color="muted" style={{ textAlign: 'center' }}>{text}</Text>
      {children && <View style={{ marginTop: 14, alignSelf: 'stretch', gap: 8 }}>{children}</View>}
    </View>
  );
}
