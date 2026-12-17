import '../global.css';
import { Gabarito_600SemiBold } from '@expo-google-fonts/gabarito/600SemiBold';
import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular';
import { Onest_500Medium } from '@expo-google-fonts/onest/500Medium';
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { registerForPush } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { SyncProvider } from '@/lib/sync';
import { ThemeProvider, useTheme } from '@/lib/theme';
import { TodayProvider } from '@/lib/today';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <SyncProvider>
          <Navigation />
        </SyncProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}

function Navigation() {
  const theme = useTheme();
  const { loading, session } = useSession();
  const [fontsLoaded, fontError] = useFonts({ Gabarito_600SemiBold, Onest_400Regular, Onest_500Medium, Onest_600SemiBold });
  const ready = !loading && (fontsLoaded || fontError !== null);
  const token = session?.token;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  useEffect(() => {
    if (token) void registerForPush(token);
  }, [token]);

  if (!ready) return null;

  return (
    // A new person gets fresh state: the key drops everything the last one loaded.
    <TodayProvider key={session?.user.id ?? 'signed-out'}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.sky[1] } }}>
        <Stack.Protected guard={session !== null}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="confirm" options={{ presentation: 'modal' }} />
          <Stack.Screen name="done" options={{ gestureEnabled: false, animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={session === null}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
      </Stack>
    </TodayProvider>
  );
}
