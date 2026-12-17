import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { request } from './api';

const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;

/** Expo Go cannot receive remote notifications on Android, and browsers are not supported. */
const supported =
  Platform.OS !== 'web' && Boolean(projectId) && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let registered: string | null = null;

/** Registers this phone for "room is overdue" alerts. The app works fully without it. */
export async function registerForPush(token: string): Promise<void> {
  if (!supported) return;
  try {
    // Loaded on demand, because importing it in Expo Go on Android already logs an error.
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('overdue', {
        name: 'Overdue rooms',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return;
    const pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await request('/push-tokens', { method: 'POST', token, body: { token: pushToken } });
    registered = pushToken;
  } catch (error) {
    console.warn('Push notifications are not available', error);
  }
}

export async function unregisterFromPush(token: string): Promise<void> {
  if (!registered) return;
  await request('/push-tokens', { method: 'DELETE', token, body: { token: registered } }).catch(() => {});
  registered = null;
}
