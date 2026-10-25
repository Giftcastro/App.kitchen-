import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Default Production Supabase Config (ensures connection even if Metro packager cache hasn't reloaded .env)
const DEFAULT_SUPABASE_URL = 'https://hazlxumtnlgdvuyluxfp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhhemx4dW10bmxnZHZ1eWx1eGZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5MzQxMTMsImV4cCI6MjEwODUxMDExM30.V5DMYUiObk0D_BNkx8l-lXc1yCxHezoI5a-hMxa8wGs';

// Helper to strip any accidental surrounding quotes or whitespace from environment variables
const sanitizeEnvVar = (val?: string): string => {
  if (!val) return '';
  return val.trim().replace(/^['"]|['"]$/g, '');
};

const rawUrl = sanitizeEnvVar(process.env.EXPO_PUBLIC_SUPABASE_URL) || DEFAULT_SUPABASE_URL;
const rawKey = sanitizeEnvVar(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) || DEFAULT_SUPABASE_ANON_KEY;

/**
 * Validates if the Supabase URL and Anon Key are properly configured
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

// Valid client URL & Key
const validSupabaseUrl = isSupabaseConfigured() ? rawUrl : DEFAULT_SUPABASE_URL;
const validSupabaseAnonKey = isSupabaseConfigured() ? rawKey : DEFAULT_SUPABASE_ANON_KEY;

export const supabase = createClient(validSupabaseUrl, validSupabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
