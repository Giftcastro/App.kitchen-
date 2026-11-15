import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '../config/supabase';

/**
 * What the Push Notifications switch in Settings shows for this device.
 * - on: this device receives kitchen messages outside the app
 * - off: the customer turned them off (or never turned them on)
 * - blocked: the phone or browser refuses notifications for the app; change it in device settings
 * - unsupported: this browser cannot receive push (for example iPhone Safari outside the Home Screen app)
 * - not_configured: the app was built without push keys
 */
export type PushStatus = 'on' | 'off' | 'blocked' | 'unsupported' | 'not_configured';

const PUSH_PREF_KEY = '@kitchen_co_push_enabled';
const PUSH_TOKEN_KEY = '@kitchen_co_push_token';

export async function getPushPreference(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(PUSH_PREF_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function setPushPreference(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // The switch still works for this session.
  }
}

async function rememberToken(token: string | null): Promise<void> {
  try {
    if (token) await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
    else await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {
    // Only used to tidy up on sign-out.
  }
}

/** Links this device to the signed-in customer. A device follows whoever signed in last. */
export async function saveDeviceSubscription(
  platform: 'ios' | 'android' | 'web',
  token: string,
  subscription?: object
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { data, error } = await supabase.rpc('register_push_subscription', {
    p_platform: platform,
    p_token: token,
    p_subscription: subscription ?? null,
  });
  if (error || data !== true) {
    console.warn('Could not save push subscription:', error?.message);
    return false;
  }
  await rememberToken(token);
  return true;
}

/** Stops this device receiving the signed-in customer's messages. Call before signing out. */
export async function removeDeviceSubscription(token?: string | null): Promise<void> {
  let target = token;
  if (!target) {
    try {
      target = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    } catch {
      target = null;
    }
  }
  if (!target || !isSupabaseConfigured()) return;
  const { error } = await supabase.rpc('unregister_push_subscription', { p_token: target });
  if (error) console.warn('Could not remove push subscription:', error.message);
  await rememberToken(null);
}
