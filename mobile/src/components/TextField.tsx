import { Eye, EyeOff, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';
import { Text } from './Text';

interface Props extends TextInputProps {
  label: string;
  error?: string | null;
  kind?: 'text' | 'password' | 'search';
}

export function TextField({ label, error, kind = 'text', ...props }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const ToggleIcon = visible ? EyeOff : Eye;

  return (
    <View style={{ gap: 6 }}>
      {kind !== 'search' && <Text variant="label" color={focused ? 'accent' : 'ink'}>{label}</Text>}
      <View style={[styles.field, { backgroundColor: error ? theme.badFill : theme.field }]}>
        {kind === 'search' && <Search size={20} color={theme.muted} />}
        <TextInput
          accessibilityLabel={label}
          placeholder={kind === 'search' ? label : undefined}
          placeholderTextColor={theme.muted}
          cursorColor={theme.accent}
          selectionColor={theme.accent}
          underlineColorAndroid="transparent"
          secureTextEntry={kind === 'password' && !visible}
          {...props}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: theme.ink }]}
        />
        {kind === 'password' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            hitSlop={12}
            onPress={() => setVisible(!visible)}
          >
            <ToggleIcon size={20} color={theme.muted} />
          </Pressable>
        )}
      </View>
      {error && <Text variant="small" color="bad" accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { height: 52, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // No edge at rest or on focus: the cursor and the label colour show which field is active.
  input: { flex: 1, height: '100%', fontFamily: fonts.regular, fontSize: 16, padding: 0 },
});
