// Phone push notifications (iOS and Android) through Expo's push service.
// The web build uses pushNotifications.ts instead; both export the same functions.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { AppLink, linkFromPushData } from '../utils/kitchenMessages';
import {
  PushStatus,
  getPushPreference,
  setPushPreference,
  saveDeviceSubscription,
  removeDeviceSubscription,
} from './pushShared';

export type { PushStatus } from './pushShared';
export { removeDeviceSubscription } from './pushShared';

let handlerInstalled = false;

function installForegroundHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  // Show messages as a banner even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('kitchen-messages', {
    name: 'Kitchen Messages',
    description: 'Lunch on its way, deliveries and messages from the kitchen',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

function projectId(): string | undefined {
  return (
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
    (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId
  );
}

async function registerDevice(askPermission: boolean): Promise<PushStatus> {
  installForegroundHandler();
  if (!projectId()) return 'not_configured';
  await ensureAndroidChannel();

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && askPermission) {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return askPermission ? 'blocked' : 'off';

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    const saved = await saveDeviceSubscription(Platform.OS === 'ios' ? 'ios' : 'android', token);
    return saved ? 'on' : 'off';
  } catch (e) {
    console.warn('Push registration failed:', e);
    return 'off';
  }
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!projectId()) return 'not_configured';
  const enabled = await getPushPreference();
  if (!enabled) return 'off';
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'on' : 'blocked';
}

/** Turns push on for this device, asking the phone's permission if needed. */
export async function enablePush(): Promise<PushStatus> {
  const result = await registerDevice(true);
  await setPushPreference(result === 'on');
  return result;
}

/** Turns push off for this device. */
export async function disablePush(): Promise<void> {
  await setPushPreference(false);
  await removeDeviceSubscription();
}

/** After sign-in: re-links this device to the customer if they turned push on before. */
export async function syncPushRegistration(): Promise<void> {
  if (await getPushPreference()) await registerDevice(false);
}

/**
 * Calls onLink when the customer taps a notification, including the tap that
 * opened the app from closed.
 */
export function subscribeToPushTaps(onLink: (link: AppLink) => void): () => void {
  installForegroundHandler();
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const link = linkFromPushData(response.notification.request.content.data);
    if (link) onLink(link);
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
