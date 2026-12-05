import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const EPHEMERAL_SESSION_KEY = '@kitchen_co_session_ephemeral';
const WEB_TAB_ACTIVE_KEY = 'kitchen_co_ephemeral_tab_active';

// Stays true only while the current native JS process is alive. A cold restart resets it.
let activeEphemeralRuntime = false;

function getWebSessionStorage(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Records whether the current sign-in should survive closing the app or browser tab.
 * rememberMe=false marks the session ephemeral so the next fresh launch signs out locally.
 */
export async function markSessionPersistence(rememberMe: boolean): Promise<void> {
  const sessionStore = getWebSessionStorage();
  if (rememberMe) {
    activeEphemeralRuntime = false;
    await AsyncStorage.removeItem(EPHEMERAL_SESSION_KEY).catch(() => {});
    try {
      sessionStore?.removeItem(WEB_TAB_ACTIVE_KEY);
    } catch {
      // Storage may be blocked in strict browser modes.
    }
    return;
  }

  activeEphemeralRuntime = true;
  await AsyncStorage.setItem(EPHEMERAL_SESSION_KEY, '1').catch(() => {});
  try {
    sessionStore?.setItem(WEB_TAB_ACTIVE_KEY, '1');
  } catch {
    // Fallback: without sessionStorage, the next page load clears the session.
  }
}

/**
 * True when the previous sign-in unchecked "Remember me" and the app or browser tab
 * has since been closed and reopened.
 */
export async function shouldClearEphemeralSessionOnStartup(): Promise<boolean> {
  try {
    const marker = await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY);
    if (marker !== '1') return false;
  } catch {
    return false;
  }

  const sessionStore = getWebSessionStorage();
  if (Platform.OS === 'web') {
    try {
      return sessionStore?.getItem(WEB_TAB_ACTIVE_KEY) !== '1';
    } catch {
      return true;
    }
  }

  return !activeEphemeralRuntime;
}

export async function clearEphemeralSessionMarker(): Promise<void> {
  activeEphemeralRuntime = false;
  await AsyncStorage.removeItem(EPHEMERAL_SESSION_KEY).catch(() => {});
  const sessionStore = getWebSessionStorage();
  try {
    sessionStore?.removeItem(WEB_TAB_ACTIVE_KEY);
  } catch {
    // Ignore restricted browser storage.
  }
}

export function resetEphemeralRuntimeForTests(): void {
  activeEphemeralRuntime = false;
}
