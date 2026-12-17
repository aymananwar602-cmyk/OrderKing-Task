import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '@/lib/theme';

/**
 * A pane of glass. The backdrop is already soft, so a translucent fill with a bright edge looks
 * the same as a live blur and stays smooth in long lists on cheap phones.
 */
export function Glass({ style, ...props }: ViewProps) {
  const theme = useTheme();
  return (
    <View
      {...props}
      style={[
        styles.pane,
        { backgroundColor: theme.glass, borderColor: theme.glassEdge, boxShadow: `0 10px 24px -14px ${theme.shadow}66` },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ pane: { borderRadius: 22, borderWidth: 1 } });
