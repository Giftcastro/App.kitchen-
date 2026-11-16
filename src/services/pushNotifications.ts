// Browser push notifications (web build) through the Web Push standard and the
// service worker in public/sw.js. Phones use pushNotifications.native.ts instead.
//
// Needs EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY at build time (the public half of the VAPID
// key pair whose private half is the push-dispatch secret WEB_PUSH_PRIVATE_KEY).
// iPhone and iPad: Safari only allows push for the app added to the Home Screen.
import { AppLink, linkFromUrl } from '../utils/kitchenMessages';
import {
  PushStatus,
  getPushPreference,
  setPushPreference,
  saveDeviceSubscription,
  removeDeviceSubscription,
} from './pushShared';

export type { PushStatus } from './pushShared';
export { removeDeviceSubscription } from './pushShared';

const VAPID_PUBLIC_KEY = (process.env.EXPO_PUBLIC_WEB_PUSH_PUBLIC_KEY || '').trim();
const SW_URL = '/sw.js';

// The address the app was opened at, read before the app rewrites it, so a tapped
// notification that opened a new tab still lands on its order or message.
const INITIAL_URL =
  typeof window !== 'undefined' && window.location ? window.location.pathname + window.location.search : '';
let initialLinkUsed = false;

const hasWindow = () => typeof window !== 'undefined' && typeof navigator !== 'undefined';

function isSupported(): boolean {
  return hasWindow() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** Lets iPhone users add the app to the Home Screen as an app, which Safari needs for push. */
function ensureWebAppManifest(): void {
  if (typeof document === 'undefined' || document.querySelector('link[rel="manifest"]')) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = '/manifest.json';
  document.head.appendChild(link);
  const meta = document.createElement('meta');
  meta.name = 'apple-mobile-web-app-capable';
  meta.content = 'yes';
  document.head.appendChild(meta);
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration(SW_URL);
  if (existing) return existing;
  await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  return navigator.serviceWorker.ready;
}

async function subscribeBrowser(askPermission: boolean): Promise<PushStatus> {
  if (!isSupported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'not_configured';

  let permission = Notification.permission;
  if (permission === 'default' && askPermission) permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';

  try {
    const reg = await registration();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      }));
    const json = sub.toJSON();
    const saved = await saveDeviceSubscription('web', sub.endpoint, {
      endpoint: sub.endpoint,
      keys: json.keys,
    });
    return saved ? 'on' : 'off';
  } catch (e) {
    console.warn('Browser push registration failed:', e);
    return 'off';
  }
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!isSupported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'not_configured';
  if (Notification.permission === 'denied') return 'blocked';
  const enabled = await getPushPreference();
  return enabled && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Turns push on for this browser. Must run from a tap: browsers only ask then. */
export async function enablePush(): Promise<PushStatus> {
  ensureWebAppManifest();
  const result = await subscribeBrowser(true);
  await setPushPreference(result === 'on');
  return result;
}

/** Turns push off for this browser. */
export async function disablePush(): Promise<void> {
  await setPushPreference(false);
  let endpoint: string | null = null;
  try {
    if (isSupported()) {
      const reg = await navigator.serviceWorker.getRegistration(SW_URL);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe();
      }
    }
  } catch {
    // Still remove it on the server below.
  }
  await removeDeviceSubscription(endpoint);
}

/** After sign-in: re-links this browser to the customer if they turned push on before. */
export async function syncPushRegistration(): Promise<void> {
  ensureWebAppManifest();
  if (await getPushPreference()) await subscribeBrowser(false);
}

/**
 * Calls onLink when the customer taps a notification. A tap with the app already
 * open arrives from the service worker; a tap that opened a new tab arrives as the
 * address the tab was opened at.
 */
export function subscribeToPushTaps(onLink: (link: AppLink) => void): () => void {
  if (!initialLinkUsed && INITIAL_URL) {
    initialLinkUsed = true;
    const link = linkFromUrl(INITIAL_URL);
    if (link) setTimeout(() => onLink(link), 0);
  }
  if (!isSupported()) return () => {};
  const onMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; url?: string } | null;
    if (data?.type === 'kitchenco:open' && typeof data.url === 'string') {
      const link = linkFromUrl(data.url);
      if (link) onLink(link);
    }
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}
