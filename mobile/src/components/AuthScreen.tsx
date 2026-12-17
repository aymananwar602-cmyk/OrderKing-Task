import type { ReactNode } from 'react';
import { Dimensions, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from './Glass';
import { useTheme } from '@/lib/theme';
import { Text } from './Text';

// Read once. A value that followed the window would move the photo and the card each time the keyboard opens.
const SCREEN_HEIGHT = Dimensions.get(Platform.OS === 'web' ? 'window' : 'screen').height;

interface Props {
  title: string;
  text: string;
  /** Long forms start higher, so every field stays above the keyboard without scrolling. */
  long?: boolean;
  children: ReactNode;
}

/** Sign-in screens open on a freshly cleaned room, with the form on a glass card that stays in place. */
export function AuthScreen({ title, text, long = false, children }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: theme.sky[1] }}>
      <Image
        source={require('../../assets/images/auth-room.jpg')}
        resizeMode="cover"
        accessible={false}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: SCREEN_HEIGHT }}
      />
      {theme.dark && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(29,13,5,0.62)' }]} />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16, paddingTop: Math.max(insets.top + 16, SCREEN_HEIGHT * (long ? 0.13 : 0.3)), paddingBottom: insets.bottom + 20,
            width: '100%', maxWidth: 480, alignSelf: 'center',
          }}
        >
          <Glass style={{ padding: 22, gap: 16, backgroundColor: theme.dark ? 'rgba(44,23,12,0.88)' : 'rgba(255,248,241,0.9)' }}>
            <View>
              <Text variant="title">{title}</Text>
              <Text color="muted">{text}</Text>
            </View>
            {children}
          </Glass>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
