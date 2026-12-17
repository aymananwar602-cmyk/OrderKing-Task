import { CloudUpload } from 'lucide-react-native';
import { View } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';
import { Text } from './Text';

type Tone = 'good' | 'warn' | 'bad' | 'accent' | 'muted';

export const RESULTS: Record<string, { label: string; tone: Tone }> = {
  done: { label: 'Done', tone: 'good' },
  due: { label: 'Due', tone: 'accent' },
  overdue: { label: 'Overdue', tone: 'bad' },
  on_time: { label: 'On time', tone: 'good' },
  late: { label: 'Late', tone: 'warn' },
  extra: { label: 'Extra', tone: 'muted' },
  pending: { label: 'Pending sync', tone: 'warn' },
  rejected: { label: 'Not accepted', tone: 'bad' },
};

export function Badge({ kind }: { kind: keyof typeof RESULTS }) {
  const theme = useTheme();
  const { label, tone } = RESULTS[kind] ?? { label: String(kind), tone: 'accent' };
  return (
    <View
      style={{
        backgroundColor: theme[`${tone}Fill`], borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4,
        flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
      }}
    >
      {kind === 'pending' && <CloudUpload size={15} color={theme[tone]} />}
      <Text variant="small" color={tone} style={{ fontFamily: fonts.semibold }}>{label}</Text>
    </View>
  );
}
