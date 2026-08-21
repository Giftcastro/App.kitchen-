import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Helper to strip any accidental surrounding quotes or whitespace from environment variables
const sanitizeEnvVar = (val?: string): string => {
  if (!val) return '';
  return val.trim().replace(/^['"]|['"]$/g, '');
};

const rawUrl = sanitizeEnvVar(process.env.EXPO_PUBLIC_SUPABASE_URL);
const rawKey = sanitizeEnvVar(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

/**
 * Validates if the Supabase URL and Anon Key are properly configured in .env
 */
export const isSupabaseConfigured = (): boolean => {
  const isValidUrl =
    Boolean(rawUrl) &&
    (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) &&
    !rawUrl.includes('your-project.supabase.co') &&
    !rawUrl.includes('mock-kitchenco.supabase.co');

  const isValidKey =
    Boolean(rawKey) &&
    rawKey !== 'your-anon-key' &&
    rawKey.length > 20;

  return isValidUrl && isValidKey;
};

// Safe fallback URL for client initialization so Metro bundle never crashes at startup
const validSupabaseUrl = isSupabaseConfigured()
  ? rawUrl
  : 'https://mock-kitchenco.supabase.co';

const validSupabaseAnonKey = isSupabaseConfigured()
  ? rawKey
  : 'mock-anon-key-placeholder-for-offline-development';

export const supabase = createClient(validSupabaseUrl, validSupabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
