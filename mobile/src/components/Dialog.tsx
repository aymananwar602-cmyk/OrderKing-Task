import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

export function Dialog({ title, text, onClose, children }: { title: string; text: string; onClose(): void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: theme.solid }]}>
          <Text variant="heading">{title}</Text>
          <Text color="muted" style={{ marginBottom: 12 }}>{text}</Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(42,18,5,0.55)' },
  card: { borderRadius: 26, padding: 24, gap: 8, width: '100%', maxWidth: 420, alignSelf: 'center' },
});
