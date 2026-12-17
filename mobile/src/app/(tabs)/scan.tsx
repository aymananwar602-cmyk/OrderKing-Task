import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { CameraOff, Flashlight, FlashlightOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/components/Button';
import { Glass } from '@/components/Glass';
import { Message } from '@/components/Message';
import { Screen } from '@/components/Screen';
import { SkeletonCards } from '@/components/Skeleton';
import { TAB_BAR_HEIGHT } from '@/components/TabBar';
import { Text } from '@/components/Text';
import { useIsOnline } from '@/lib/network';
import { parseRoomQr } from '@/lib/qr';
import { GOLD } from '@/lib/theme';

const HINT = "Point the camera at the room's QR code";

export default function Scan() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const online = useIsOnline();
  const [permission, askPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const handled = useRef(false);

  // Ready for the next code each time the tab opens.
  useEffect(() => {
    if (focused) handled.current = false;
    else setTorch(false);
  }, [focused]);

  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => {
      setProblem(null);
      handled.current = false;
    }, 2500);
    return () => clearTimeout(timer);
  }, [problem]);

  function onScan(data: string) {
    if (handled.current) return; // the camera reports the same code many times a second
    handled.current = true;
    const code = parseRoomQr(data);
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(code ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
    }
    if (!code) {
      setProblem('This is not a room code. Look for the sheet beside the door.');
      return;
    }
    router.push({ pathname: '/confirm', params: { ...code, scannedAt: new Date().toISOString() } });
  }

  if (!permission) return <Screen><View style={{ padding: 16, paddingTop: insets.top + 16 }}><SkeletonCards count={3} /></View></Screen>;

  if (!permission.granted || cameraError) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 16, paddingBottom: TAB_BAR_HEIGHT }}>
          <Glass>
            {cameraError ? (
              <Message icon={CameraOff} title="The camera did not start" text="Close other apps that use the camera, then try again.">
                <Button title="Try again" variant="glass" onPress={() => setCameraError(null)} />
              </Message>
            ) : (
              <Message icon={CameraOff} title="Camera access is needed" text="A cleaning only counts after you scan the QR code in the room.">
                {permission.canAskAgain ? (
                  <Button title="Allow camera" onPress={askPermission} />
                ) : (
                  <Button title="Open settings" onPress={() => void Linking.openSettings()} />
                )}
              </Message>
            )}
          </Glass>
        </View>
      </Screen>
    );
  }

  const frame = Math.min(width * 0.7, height * 0.42, 320);
  const TorchIcon = torch ? FlashlightOff : Flashlight;

  return (
    <View style={{ flex: 1, backgroundColor: '#170A03' }}>
      {focused && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onScan(data)}
          onMountError={({ message }) => setCameraError(message)}
        />
      )}

      <View style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 20 }]} pointerEvents="box-none">
        <View style={styles.row}>
          <View style={styles.smoked}>
            <Text variant="heading" style={styles.white}>Scan room</Text>
            <Text variant="small" style={styles.white}>{online ? 'On entry, before you start' : 'Offline. Your scan is saved on this phone.'}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={torch ? 'Turn light off' : 'Turn light on'} onPress={() => setTorch(!torch)} style={[styles.smoked, styles.torch]}>
            <TorchIcon size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* A window frame to aim through */}
        <Svg width={frame} height={frame} viewBox="0 0 100 100" style={{ alignSelf: 'center' }} pointerEvents="none">
          <Path
            d="M3 26V13A10 10 0 0 1 13 3H26M74 3H87A10 10 0 0 1 97 13V26M97 74V87A10 10 0 0 1 87 97H74M26 97H13A10 10 0 0 1 3 87V74"
            fill="none" stroke={problem ? '#FF9BA6' : GOLD} strokeWidth={4} strokeLinecap="round"
          />
        </Svg>

        <View accessibilityLiveRegion="assertive" style={[styles.smoked, { alignSelf: 'center' }, problem && { backgroundColor: 'rgba(130,16,38,0.9)' }]}>
          <Text variant="strong" style={[styles.white, { textAlign: 'center' }]}>{problem ?? HINT}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  smoked: { backgroundColor: 'rgba(30,13,4,0.64)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 },
  torch: { width: 56, height: 56, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'center', justifyContent: 'center' },
  white: { color: '#FFFFFF' },
});
