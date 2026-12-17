import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';
import { BRAND, fonts, useTheme } from '@/lib/theme';
import { Text } from './Text';

interface Props extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'glass' | 'plain' | 'danger';
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({ title, variant = 'primary', icon: Icon, busy = false, disabled, ...props }: Props) {
  const theme = useTheme();
  const solid = variant === 'primary' || variant === 'danger';
  const color = solid ? '#FFFFFF' : variant === 'plain' ? theme.accent : theme.ink;
  const background = { primary: BRAND, danger: '#96132B', glass: theme.field, plain: 'transparent' }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: Boolean(disabled || busy) }}
      disabled={disabled || busy}
      {...props}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        variant === 'glass' && { borderWidth: 1, borderColor: theme.line },
      ]}
    >
      {busy ? <ActivityIndicator color={color} /> : Icon && <Icon size={20} color={color} />}
      <Text style={{ color, fontFamily: fonts.semibold }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52, borderRadius: 16, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
});
