import { OTP_LENGTH } from '../utils/authSecurity';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { UserProfile, UserRole } from '../types';
import { supabase, isSupabaseConfigured, SUPABASE_AUTH_STORAGE_KEY } from '../config/supabase';
import { clearRecoveryProof, isRecoveryProven, markRecoveryProven } from '../utils/recoveryProof';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reportError } from '../services/errorReporting';
import { redeemStaffInviteInDb } from '../services/supabaseDataService';
import { chooseAvatar } from '../services/avatars';
import { removeDeviceSubscription } from '../services/pushShared';
import {
  clearEphemeralSessionMarker,
  markSessionPersistence,
  shouldClearEphemeralSessionOnStartup,
} from '../utils/sessionPersistence';

const INCOMPLETE_REGISTRATION_MESSAGE =
  'Your registration is not finished. Please sign up with this email to complete it.';

const RESET_LINK_INVALID_MESSAGE =
  'This password reset link has expired or was already used. Request a new one.';

const hasCompletedRegistration = (profile: any): boolean =>
  Boolean(profile && (profile.company_id || profile.role === 'admin' || profile.role === 'chef'));

const AUTH_STORAGE_KEY = '@kitchen_co_user_profile';

/** The only profile fields a person may change about themselves. Role, company and site never pass through here. */
type EditableProfileFields = Partial<Pick<UserProfile, 'fullName' | 'phoneNumber' | 'avatarUrl'>>;

/** Builds the signed-in profile from the database row only. Nothing is filled in from sample data. */
const profileFromRow = (sbUser: any, row: any): UserProfile => {
  const email = String(sbUser?.email || row?.email || '').trim().toLowerCase();
  return {
    id: sbUser.id,
    email,
    fullName:
      row?.full_name ||
      sbUser?.user_metadata?.full_name ||
      sbUser?.user_metadata?.name ||
      email.split('@')[0].replace('.', ' '),
    phoneNumber: row?.phone_number || '',
    role: (row?.role as UserRole) || 'user',
    companyId: row?.company_id || '',
    companyName: row?.companies?.name || '',
    locationName: row?.location_name || '',
    buildingName: row?.building_name || row?.location_name || '',
    deliveryFloor: row?.delivery_floor || '',
    avatarUrl: chooseAvatar(row?.avatar_url, sbUser),
    createdAt: row?.created_at || new Date().toISOString(),
  };
};

/** True when the auth server could not be reached, as opposed to it rejecting the session. */
const isUnreachable = (err: any): boolean =>
  err?.name === 'AuthRetryableFetchError' || !err?.status || err.status >= 500;

interface AuthContextType {
  currentUser: UserProfile | null;
  isLoading: boolean;
  error: string | null;
  domainError: string | null;
  otpSentEmail: string | null;
  pendingOtpData: { email: string; phone?: string } | null;
  pendingOAuthUser: { id: string; email: string; fullName: string; provider?: string } | null;
  isPasswordRecoveryMode: boolean;
  recoveryEmail: string;
  verifyDomainAndSendOtp: (email: string, phoneNumber?: string) => Promise<boolean>;
  sendPin: (email: string) => Promise<boolean>;
  verifyPin: (email: string, pin: string) => Promise<boolean>;
  completeRegistration: (data: {
    fullName: string;
    password?: string;
    companyId: string;
    companyName: string;
    locationName: string;
    buildingName?: string;
    deliveryFloor?: string;
    phoneNumber: string;
    email: string;
  }) => Promise<UserProfile>;
  /** Finishes sign-up for someone invited as Kitchen Staff or Admin (migration v14). */
  completeStaffRegistration: (data: {
    fullName: string;
    phoneNumber: string;
    password: string;
    inviteToken: string;
  }) => Promise<UserProfile>;
  signInWithPassword: (email: string, password: string, rememberMe?: boolean) => Promise<boolean>;
  signInWithSocial: (provider: 'google' | 'apple') => Promise<boolean>;
  updateDropoffFloor: (newFloor: string) => Promise<void>;
  /** Picks the customer's site and drop-off floor. The database checks both and may adjust the floor. */
  updateDeliveryPoint: (locationName: string, floor: string) => Promise<{ ok: boolean; error?: string }>;
  updateUserProfile: (updates: EditableProfileFields) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  forgotPassword: (email: string) => Promise<boolean>;
  verifyRecoveryOtp: (email: string, token: string) => Promise<boolean>;
  resetUserPassword: (newPassword: string) => Promise<boolean>;
  clearPasswordRecoveryMode: () => void;
  clearPendingOAuthUser: () => void;
  signOut: () => Promise<void>;
  clearErrors: () => void;
  hasPromptedDeliveryDate: boolean;
  markDeliveryDatePrompted: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Helper to parse query and hash parameters from a deep link or web URL
 * (e.g. kitchenco://reset-password#access_token=...&refresh_token=...&type=recovery)
 */
const parseAuthUrlParams = (url: string): Record<string, string> => {
  const params: Record<string, string> = {};
  try {
    const queryIndex = url.indexOf('?');
    const hashIndex = url.indexOf('#');

    const segments: string[] = [];
    if (queryIndex !== -1) {
      const end = hashIndex !== -1 && hashIndex > queryIndex ? hashIndex : url.length;
      segments.push(url.substring(queryIndex + 1, end));
    }
    if (hashIndex !== -1) {
      segments.push(url.substring(hashIndex + 1));
    }

    segments.forEach((seg) => {
      seg.split('&').forEach((pair) => {
        const [rawKey, rawVal] = pair.split('=');
        if (rawKey && rawVal !== undefined) {
          params[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
        }
      });
    });
  } catch (err) {
    console.warn('Failed to parse auth URL params:', err);
  }
  return params;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [otpSentEmail, setOtpSentEmail] = useState<string | null>(null);
  const [pendingOtpData, setPendingOtpData] = useState<{ email: string; phone?: string } | null>(null);
  const [pendingOAuthUser, setPendingOAuthUser] = useState<{
    id: string;
    email: string;
    fullName: string;
    provider?: string;
  } | null>(null);
  const [hasPromptedDeliveryDate, setHasPromptedDeliveryDate] = useState<boolean>(false);
  const [isPasswordRecoveryMode, setIsPasswordRecoveryMode] = useState<boolean>(false);
  const [recoveryEmail, setRecoveryEmail] = useState<string>('');
  const [failedPinAttempts, setFailedPinAttempts] = useState<number>(0);
  const [pinLockoutUntil, setPinLockoutUntil] = useState<number>(0);

  const markDeliveryDatePrompted = useCallback(() => {
    setHasPromptedDeliveryDate(true);
  }, []);

  const clearPasswordRecoveryMode = useCallback(() => {
    setIsPasswordRecoveryMode(false);
  }, []);

  const clearPendingOAuthUser = useCallback(() => {
    setPendingOAuthUser(null);
  }, []);

  const isLegacyDummyProfile = (profile: Partial<UserProfile> | null | undefined): boolean => {
    if (!profile) return false;
    const id = String(profile.id || '');
    const email = String(profile.email || '').toLowerCase();
    return (
      id.startsWith('usr_google_') ||
      id.startsWith('usr_apple_') ||
      id.startsWith('usr_demo_') ||
      id === 'usr_admin_demo' ||
      email === 'alex.google@example.com' ||
      email === 'alex.apple@example.com' ||
      email === 'demo.customer@example.com'
    );
  };

  /** Returns 'error' only when the profile could not be read; the caller decides what to fall back to. */
  const hydrateFromSupabaseSessionUser = useCallback(
    async (sbUser: any, isFromOAuthOrCallback: boolean = false): Promise<'signed_in' | 'not_registered' | 'error'> => {
      if (!sbUser?.id || !isSupabaseConfigured()) return 'error';

      const cleanEmail = (sbUser.email || '').trim().toLowerCase();

      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('*, companies(name)')
        .eq('id', sbUser.id)
        .maybeSingle();

      const provider =
        sbUser.app_metadata?.provider ||
        (Array.isArray(sbUser.app_metadata?.providers)
          ? sbUser.app_metadata.providers.find((p: string) => p === 'google' || p === 'apple')
          : undefined);

      const isOAuthAccount = provider === 'google' || provider === 'apple' || isFromOAuthOrCallback;
      const hasCompletedProfile = hasCompletedRegistration(profileData);

      if (profileErr) return 'error';

      if (hasCompletedProfile) {
        const userProfile = profileFromRow(sbUser, profileData);
        setPendingOAuthUser(null);
        setCurrentUser(userProfile);
        await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userProfile));
        return 'signed_in';
      }

      if (isOAuthAccount) {
        // New Google/Apple OAuth user: only collect their Full Name & Email and pre-populate "Complete Your Profile"
        const extractedFullName = (
          profileData?.full_name ||
          sbUser.user_metadata?.full_name ||
          sbUser.user_metadata?.name ||
          ''
        ).trim();

        setCurrentUser(null);
        await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
        setOtpSentEmail(cleanEmail);
        setPendingOtpData({ email: cleanEmail });
        setPendingOAuthUser({
          id: sbUser.id,
          email: cleanEmail,
          fullName: extractedFullName,
          provider: provider || 'google',
        });
        return 'not_registered';
      }

      // Drops a profile cached by an older build whose registration never saved.
      setCurrentUser(null);
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return 'not_registered';
    },
    []
  );

  const dropLocalSignIn = useCallback(async () => {
    setCurrentUser(null);
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  }, []);

  // Restore stored session on mount & listen for password recovery / OAuth deep links & auth events
  useEffect(() => {
    const restoreSession = async () => {
      try {
        let isRecoveryUrl = false;
        let isOAuthCallbackUrl = false;

        // Check if app was opened via a password reset link or OAuth callback on web
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          const fullUrl = window.location.href;
          const pathname = window.location.pathname.toLowerCase();
          if (fullUrl.includes('type=recovery') || pathname.includes('reset-password')) {
            isRecoveryUrl = true;
          }
          if (
            pathname.includes('/auth/callback') ||
            fullUrl.includes('code=') ||
            fullUrl.includes('access_token=')
          ) {
            isOAuthCallbackUrl = true;
          }
        }

        // The stored profile is only a cache. It never signs anyone in by itself:
        // the account must have a live session that the auth server still accepts.
        let cached: UserProfile | null = null;
        try {
          const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
          cached = stored ? JSON.parse(stored) : null;
        } catch {
          cached = null;
        }
        if (cached && isLegacyDummyProfile(cached)) cached = null;

        if (!isSupabaseConfigured()) {
          await dropLocalSignIn();
          return;
        }

        // If the previous sign-in unchecked "Remember me" and the app or tab was closed,
        // clear the stored session before restoring anything.
        if (await shouldClearEphemeralSessionOnStartup()) {
          await clearEphemeralSessionMarker();
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          await AsyncStorage.removeItem(SUPABASE_AUTH_STORAGE_KEY).catch(() => {});
          await dropLocalSignIn();
          return;
        }

        // Waits until any code in the link has been checked by the auth server.
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (isRecoveryUrl) {
          // The address alone proves nothing. Only a link the server confirmed opens the
          // new-password form; otherwise a signed-in browser could have its password
          // changed by anyone who types this address.
          if (isRecoveryProven() && session?.user) {
            if (session.user.email) setRecoveryEmail(session.user.email);
            setCurrentUser(null);
            setIsPasswordRecoveryMode(true);
            return;
          }
          if (/[?#&](code|token_hash|error|error_code)=/.test(window.location.href)) {
            setError(RESET_LINK_INVALID_MESSAGE);
          }
        }

        if (!session?.user) {
          await dropLocalSignIn();
          return;
        }

        // getSession reads local storage only. getUser asks the server, which
        // rejects a deleted account, a revoked session or an expired token.
        const { data: verified, error: verifyErr } = await supabase.auth.getUser();
        if (verifyErr || !verified?.user) {
          if (isUnreachable(verifyErr) && cached?.id === session.user.id) {
            setCurrentUser(cached);
            return;
          }
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          await dropLocalSignIn();
          return;
        }

        const outcome = await hydrateFromSupabaseSessionUser(verified.user, isOAuthCallbackUrl);
        if (outcome === 'error') {
          if (cached?.id === verified.user.id) {
            setCurrentUser(cached);
          } else {
            await dropLocalSignIn();
          }
        }
      } catch (err) {
        console.warn('Error restoring session:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();

    // Handle incoming deep links (kitchenco://reset-password, kitchenco://auth/callback, or Expo Go)
    const handleDeepLinkUrl = async (url: string | null) => {
      // On the web the Supabase client reads the address bar itself (see restoreSession).
      if (!url || Platform.OS === 'web') return;
      const isRecoveryLink =
        url.includes('reset-password') ||
        url.includes('type=recovery');
      const isOAuthCallback =
        url.includes('auth/callback') ||
        url.includes('auth-callback');

      if ((!isRecoveryLink && !isOAuthCallback) || !isSupabaseConfigured()) return;

      const params = parseAuthUrlParams(url);
      let sessionUser: any = null;
      try {
        // Only single-use codes are accepted. A link that carries ready-made session
        // tokens is ignored: anyone could send one to sign this device into their account.
        if (params.token_hash && isRecoveryLink) {
          const { data } = await supabase.auth.verifyOtp({
            token_hash: params.token_hash,
            type: 'recovery',
          });
          sessionUser = data?.user;
        } else if (params.code) {
          const { data } = await supabase.auth.exchangeCodeForSession(params.code);
          sessionUser = data?.user;
        }
      } catch (err) {
        console.warn('Error hydrating session from deep link:', err);
      }

      if (isRecoveryLink) {
        if (!sessionUser) {
          setError(RESET_LINK_INVALID_MESSAGE);
          return;
        }
        markRecoveryProven();
        if (sessionUser.email) setRecoveryEmail(sessionUser.email);
        setCurrentUser(null);
        setIsPasswordRecoveryMode(true);
        return;
      }

      if (sessionUser) {
        await hydrateFromSupabaseSessionUser(sessionUser, true);
      }
    };

    Linking.getInitialURL().then(handleDeepLinkUrl).catch(() => {});
    const linkSub = Linking.addEventListener('url', (event) => {
      handleDeepLinkUrl(event.url);
    });

    // Listen for Supabase PASSWORD_RECOVERY and SIGNED_IN events (including Google/Apple OAuth redirect)
    let authSub: { unsubscribe: () => void } | null = null;
    if (isSupabaseConfigured()) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          markRecoveryProven();
          if (session?.user?.email) {
            setRecoveryEmail(session.user.email);
          }
          setCurrentUser(null);
          setIsPasswordRecoveryMode(true);
        } else if (event === 'SIGNED_OUT') {
          // Also fires when the server refuses to refresh the session, for example
          // because the account was deleted or signed out elsewhere.
          dropLocalSignIn().catch(() => {});
        } else if (event === 'SIGNED_IN' && session?.user) {
          const provider = session.user.app_metadata?.provider;
          const isSocial = provider === 'google' || provider === 'apple';
          const isCallbackPath =
            Platform.OS === 'web' &&
            typeof window !== 'undefined' &&
            window.location.pathname.toLowerCase().includes('/auth/callback');

          if (isSocial || isCallbackPath) {
            hydrateFromSupabaseSessionUser(session.user, true).catch((e) =>
              console.warn('OAuth hydration notice:', e)
            );
          }
        }
      });
      authSub = data.subscription;
    }

    return () => {
      linkSub.remove();
      if (authSub) authSub.unsubscribe();
    };
  }, [hydrateFromSupabaseSessionUser, dropLocalSignIn]);

  const clearErrors = useCallback(() => {
    setError(null);
    setDomainError(null);
  }, []);

  const sendPin = async (email: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid personal or corporate email address.');
        setIsLoading(false);
        return false;
      }

      if (!isSupabaseConfigured()) {
        setError('Authentication service is not configured.');
        setIsLoading(false);
        return false;
      }

      // Sign-up is verified by the 8-digit code only. No redirect link is requested; the
      // email template should carry {{ .Token }} and no confirmation link.
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (otpError) {
        console.warn('Supabase signInWithOtp notice:', otpError.message);
        setError(otpError.message || 'Could not send 8-digit PIN to your email.');
        setIsLoading(false);
        return false;
      }

      setOtpSentEmail(cleanEmail);
      setPendingOtpData({ email: cleanEmail });
      setFailedPinAttempts(0);
      setPinLockoutUntil(0);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not dispatch 8-digit PIN.');
      setIsLoading(false);
      return false;
    }
  };

  const verifyPin = async (email: string, pin: string): Promise<boolean> => {
    clearErrors();

    const now = Date.now();
    if (pinLockoutUntil > now) {
      const remainingSeconds = Math.ceil((pinLockoutUntil - now) / 1000);
      setError(`Too many failed PIN attempts. Please wait ${remainingSeconds}s before trying again.`);
      return false;
    }

    setIsLoading(true);
    try {
      const cleanPin = pin.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (cleanPin.length !== OTP_LENGTH || !/^\d+$/.test(cleanPin)) {
        setError(`Verification PIN must be exactly ${OTP_LENGTH} numeric digits.`);
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        try {
          const { data: verified, error: verifyErr } = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanPin,
            type: 'email',
          });
          if (!verifyErr) {
            setFailedPinAttempts(0);
            setPinLockoutUntil(0);
            // A returning customer who proved their email goes straight in.
            await hydrateFromSupabaseSessionUser(verified.user);
            setIsLoading(false);
            return true;
          }

          // Fallback check if token was issued under 'signup' OTP type
          const { data: verifiedSignup, error: signupVerifyErr } = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanPin,
            type: 'signup',
          });
          if (!signupVerifyErr) {
            setFailedPinAttempts(0);
            setPinLockoutUntil(0);
            await hydrateFromSupabaseSessionUser(verifiedSignup.user);
            setIsLoading(false);
            return true;
          }
        } catch (e) {
          console.warn('Supabase verifyOtp notice:', e);
        }
      }

      const nextAttempts = failedPinAttempts + 1;
      setFailedPinAttempts(nextAttempts);
      if (nextAttempts >= 5) {
        setPinLockoutUntil(Date.now() + 60_000);
        setError('Too many failed PIN attempts. Verification locked for 60 seconds.');
      } else {
        setError('The 8-digit PIN entered is incorrect or expired. Please check your inbox or tap Resend.');
      }
      setIsLoading(false);
      return false;
    } catch (err: any) {
      setError(err.message || 'Error verifying PIN.');
      setIsLoading(false);
      return false;
    }
  };

  const completeRegistration = async (data: {
    fullName: string;
    password?: string;
    companyId: string;
    companyName: string;
    locationName: string;
    buildingName?: string;
    deliveryFloor?: string;
    phoneNumber: string;
    email: string;
  }): Promise<UserProfile> => {
    clearErrors();
    setIsLoading(true);

    try {
      const isUuid = (val?: string) =>
        Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

      if (!isSupabaseConfigured()) {
        throw new Error('Authentication service is not configured.');
      }
      if (!isUuid(data.companyId)) {
        throw new Error('Your company could not be confirmed. Please go back and choose it again.');
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      const resolvedUserId = session?.user?.id;
      if (!resolvedUserId) {
        throw new Error('Your verification has expired. Please sign up again.');
      }
      // The email is the one the auth server confirmed, never the one typed into the form.
      const cleanEmail = (session?.user?.email || data.email || '').trim().toLowerCase();

      const authUpdatePayload: { password?: string; data: Record<string, unknown> } = {
        data: {
          full_name: data.fullName.trim(),
          company_id: data.companyId,
          company_name: data.companyName,
          location_name: data.locationName,
          delivery_floor: data.deliveryFloor || null,
          phone_number: data.phoneNumber,
        },
      };
      if (data.password && data.password.length > 0) {
        authUpdatePayload.password = data.password;
      }

      const { error: updateErr } = await supabase.auth.updateUser(authUpdatePayload);

      // Retrying after a failed save sends the same password, which Supabase rejects.
      const isSamePassword =
        updateErr?.code === 'same_password' || /different from the old password/i.test(updateErr?.message || '');
      if (updateErr && !isSamePassword) {
        throw new Error(updateErr.message);
      }

      // Nobody enters the app unless this save succeeds.
      const { error: saveErr } = await supabase.from('profiles').upsert(
        {
          id: resolvedUserId,
          email: cleanEmail,
          full_name: data.fullName.trim(),
          role: 'user',
          company_id: data.companyId,
          location_name: data.locationName,
          building_name: data.buildingName || data.locationName,
          // Empty means the database picks the site's default drop-off.
          delivery_floor: data.deliveryFloor || null,
          phone_number: data.phoneNumber,
        },
        { onConflict: 'id' }
      );
      if (saveErr) {
        throw new Error(saveErr.message);
      }

      // Read back the database-normalized site and floor so any trigger-assigned default is shown immediately.
      const { data: savedRow } = await supabase
        .from('profiles')
        .select('location_name, building_name, delivery_floor')
        .eq('id', resolvedUserId)
        .maybeSingle();

      const resolvedLocation = savedRow?.location_name || data.locationName;
      const resolvedBuilding = savedRow?.building_name || data.buildingName || resolvedLocation;
      const resolvedFloor = savedRow?.delivery_floor || data.deliveryFloor || '';

      const newProfile: UserProfile = {
        id: resolvedUserId,
        email: cleanEmail,
        fullName: data.fullName.trim(),
        phoneNumber: data.phoneNumber,
        role: 'user',
        companyId: data.companyId,
        companyName: data.companyName,
        locationName: resolvedLocation,
        buildingName: resolvedBuilding,
        deliveryFloor: resolvedFloor,
        createdAt: new Date().toISOString(),
      };

      await markSessionPersistence(true);
      setPendingOAuthUser(null);
      setCurrentUser(newProfile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newProfile));
      setIsLoading(false);
      return newProfile;
    } catch (err: any) {
      reportError('complete_registration', err);
      setIsLoading(false);
      throw new Error(err.message || 'Could not finalize profile registration.');
    }
  };

  const completeStaffRegistration = async (data: {
    fullName: string;
    phoneNumber: string;
    password: string;
    inviteToken: string;
  }): Promise<UserProfile> => {
    clearErrors();
    setIsLoading(true);
    try {
      if (!isSupabaseConfigured()) throw new Error('Authentication service is not configured.');
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId) throw new Error('Your verification has expired. Please sign up again.');

      // Password first: if the invitation then fails, nothing about the account's access has changed.
      const { error: pwdErr } = await supabase.auth.updateUser({
        password: data.password,
        data: { full_name: data.fullName.trim(), phone_number: data.phoneNumber.trim() },
      });
      const isSamePassword =
        pwdErr?.code === 'same_password' || /different from the old password/i.test(pwdErr?.message || '');
      if (pwdErr && !isSamePassword) throw new Error(pwdErr.message);

      // The database checks the invitation and gives the role. The app cannot set a role itself.
      await redeemStaffInviteInDb(data.inviteToken, data.fullName.trim(), data.phoneNumber.trim());

      const { data: row, error: rowErr } = await supabase
        .from('profiles')
        .select('*, companies(name)')
        .eq('id', userId)
        .single();
      if (rowErr || !row || (row.role !== 'chef' && row.role !== 'admin')) {
        throw new Error('Your staff access could not be confirmed. Please sign in again.');
      }

      const profile = profileFromRow(session!.user, row);
      setPendingOAuthUser(null);
      setCurrentUser(profile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
      setIsLoading(false);
      return profile;
    } catch (err: any) {
      reportError('complete_staff_registration', err);
      setIsLoading(false);
      throw new Error(err.message || 'Could not finish joining the team.');
    }
  };

  const signInWithSocial = async (provider: 'google' | 'apple'): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      if (!isSupabaseConfigured()) {
        setError('Supabase OAuth is not configured.');
        setIsLoading(false);
        return false;
      }

      const redirectUrl =
        Platform.OS === 'web' && typeof window !== 'undefined'
          ? `${window.location.origin}/auth/callback`
          : Linking.createURL('auth/callback');

      const isNative = Platform.OS !== 'web';
      const { data: oauthData, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: redirectUrl,
          // On a phone the Supabase client cannot open a browser itself.
          skipBrowserRedirect: isNative,
          queryParams:
            provider === 'google'
              ? {
                  access_type: 'offline',
                  prompt: 'select_account',
                }
              : undefined,
        },
      });

      if (oauthError) {
        setError(oauthError.message || `Could not sign in with ${provider}.`);
        setIsLoading(false);
        return false;
      }

      if (isNative) {
        if (!oauthData?.url) {
          setError(`Could not sign in with ${provider}.`);
          setIsLoading(false);
          return false;
        }
        const result = await WebBrowser.openAuthSessionAsync(oauthData.url, redirectUrl);
        if (result.type !== 'success' || !result.url) {
          // Closed or cancelled by the person: not an error.
          setIsLoading(false);
          return false;
        }
        const code = parseAuthUrlParams(result.url).code;
        let signedInUser: any = null;
        if (code) {
          const { data: exchanged } = await supabase.auth.exchangeCodeForSession(code);
          signedInUser = exchanged?.user || null;
        }
        if (!signedInUser) {
          // The same link may already have been handled by the deep-link listener.
          const { data: current } = await supabase.auth.getSession();
          signedInUser = current?.session?.user || null;
        }
        if (!signedInUser) {
          setError(`Sign-in with ${provider} was not completed. Please try again.`);
          setIsLoading(false);
          return false;
        }
        await hydrateFromSupabaseSessionUser(signedInUser, true);
        setIsLoading(false);
        return true;
      }

      // On web, browser redirects to Google/Apple OAuth screen and returns to /auth/callback
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || `Failed to sign in with ${provider}.`);
      setIsLoading(false);
      return false;
    }
  };

  const verifyDomainAndSendOtp = async (email: string, _phoneNumber?: string): Promise<boolean> => {
    return sendPin(email);
  };

  const signInWithPassword = async (email: string, password: string, rememberMe: boolean = true): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      if (!password || password.length < 4) {
        setError('Please enter your password.');
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        const { data, error: sbError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (sbError) {
          setError(sbError.message || 'Invalid email or password.');
          setIsLoading(false);
          return false;
        }

        if (data?.user) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*, companies(name)')
            .eq('id', data.user.id)
            .single();

          if (!hasCompletedRegistration(profileData)) {
            await supabase.auth.signOut();
            setError(INCOMPLETE_REGISTRATION_MESSAGE);
            setIsLoading(false);
            return false;
          }

          const userProfile = profileFromRow(data.user, profileData);
          await markSessionPersistence(rememberMe);
          setCurrentUser(userProfile);
          if (rememberMe) {
            await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userProfile));
          } else {
            await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
          }
          setIsLoading(false);
          return true;
        }
      }

      setError('Database connection is not configured.');
      setIsLoading(false);
      return false;
    } catch (err: any) {
      setError(err.message || 'Failed to sign in. Please check your credentials.');
      setIsLoading(false);
      return false;
    }
  };

  const updateDeliveryPoint = async (locationName: string, floor: string): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in again.' };
    if (!isSupabaseConfigured()) {
      const local: UserProfile = { ...currentUser, locationName, deliveryFloor: floor };
      setCurrentUser(local);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(local));
      return { ok: true };
    }
    // The database decides: the site must be the company's, the floor must be at that site.
    const { data, error } = await supabase
      .from('profiles')
      .update({ location_name: locationName, delivery_floor: floor })
      .eq('id', currentUser.id)
      .select('location_name, building_name, delivery_floor')
      .single();
    if (error || !data) {
      return { ok: false, error: error?.message || 'Your delivery point could not be saved. Please try again.' };
    }
    const updated: UserProfile = {
      ...currentUser,
      locationName: data.location_name || '',
      buildingName: data.building_name || data.location_name || '',
      deliveryFloor: data.delivery_floor || '',
    };
    setCurrentUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    return { ok: true };
  };

  const updateDropoffFloor = async (newFloor: string) => {
    if (!currentUser) return;
    await updateDeliveryPoint(currentUser.locationName, newFloor);
  };

  const updateUserProfile = async (updates: EditableProfileFields): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in again.' };

    const dbUpdates: Record<string, any> = {};
    if (updates.fullName !== undefined) dbUpdates.full_name = updates.fullName.trim();
    if (updates.phoneNumber !== undefined) dbUpdates.phone_number = updates.phoneNumber.trim();

    if (isSupabaseConfigured() && Object.keys(dbUpdates).length > 0) {
      const { error: dbErr } = await supabase.from('profiles').update(dbUpdates).eq('id', currentUser.id);
      if (dbErr) {
        return { ok: false, error: dbErr.message || 'Your changes could not be saved. Please try again.' };
      }
      // Best-effort sync to auth metadata so OAuth/session fallbacks stay consistent.
      supabase.auth.updateUser({ data: dbUpdates }).catch(() => {});
    }

    const updated: UserProfile = {
      ...currentUser,
      ...updates,
      ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() } : {}),
      ...(updates.phoneNumber !== undefined ? { phoneNumber: updates.phoneNumber.trim() } : {}),
    };
    setCurrentUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
    return { ok: true };
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in again.' };
    if (!currentPassword) {
      return { ok: false, error: 'Enter your current password.' };
    }
    if (newPassword === currentPassword) {
      return { ok: false, error: 'Choose a new password that is different from your current one.' };
    }
    if (!newPassword || newPassword.length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters.' };
    }
    if (!isSupabaseConfigured()) {
      return { ok: false, error: 'Authentication service is not configured.' };
    }
    // The auth server checks current_password itself ("Require current password" in Supabase).
    const { error: updateErr } = await supabase.auth.updateUser({
      password: newPassword,
      current_password: currentPassword,
    });
    if (updateErr) {
      const code = (updateErr as { code?: string }).code;
      if (code === 'invalid_credentials' || /current password/i.test(updateErr.message || '')) {
        return { ok: false, error: 'Your current password is incorrect.' };
      }
      if (code === 'reauthentication_needed') {
        return { ok: false, error: 'For your security, sign out and sign in again, then change your password.' };
      }
      return { ok: false, error: updateErr.message || 'Your password could not be updated. Please try again.' };
    }
    // A changed password must lock out any other device that still holds the old session.
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {});
    return { ok: true };
  };

  const forgotPassword = async (email: string): Promise<boolean> => {
    clearErrors();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return false;
    }

    setRecoveryEmail(cleanEmail);

    if (isSupabaseConfigured()) {
      try {
        const redirectUrl =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? `${window.location.origin}/auth/reset-password?type=recovery`
            : Linking.createURL('reset-password');

        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: redirectUrl,
        });
        if (resetErr) {
          setError(resetErr.message);
          return false;
        }
      } catch (e: any) {
        setError(e?.message || 'Failed to send password reset email.');
        return false;
      }
    }

    return true;
  };

  const verifyRecoveryOtp = async (email: string, token: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanToken = token.trim();
      if (cleanToken.length !== OTP_LENGTH) {
        setError('Please enter the 8-digit recovery code from your email.');
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: cleanToken,
          type: 'recovery',
        });

        if (verifyErr) {
          setError(verifyErr.message || 'Invalid or expired recovery code.');
          setIsLoading(false);
          return false;
        }
      }

      markRecoveryProven();
      setRecoveryEmail(cleanEmail);
      setIsPasswordRecoveryMode(true);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not verify recovery code.');
      setIsLoading(false);
      return false;
    }
  };

  const resetUserPassword = async (newPassword: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      if (!newPassword || newPassword.length < 8) {
        setError('New password must be at least 8 characters.');
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        // Refuse unless the auth server confirmed a reset link or code in this session.
        if (!isRecoveryProven()) {
          setIsPasswordRecoveryMode(false);
          setError(RESET_LINK_INVALID_MESSAGE);
          setIsLoading(false);
          return false;
        }

        const { data, error: updateErr } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (updateErr) {
          setError(updateErr.message || 'Failed to update password. Your reset link may have expired.');
          setIsLoading(false);
          return false;
        }
        clearRecoveryProof();

        // Clear URL hash on web if present
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        // Hydrate the user's profile and sign them straight in
        if (data?.user) {
          const { data: profileData } = await supabase
            .from('profiles')
            .select('*, companies(name)')
            .eq('id', data.user.id)
            .single();

          if (!hasCompletedRegistration(profileData)) {
            await supabase.auth.signOut();
            setIsPasswordRecoveryMode(false);
            setError(INCOMPLETE_REGISTRATION_MESSAGE);
            setIsLoading(false);
            return false;
          }

          const userProfile = profileFromRow({ ...data.user, email: data.user.email || recoveryEmail }, profileData);
          setIsPasswordRecoveryMode(false);
          setCurrentUser(userProfile);
          await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userProfile));
          setIsLoading(false);
          return true;
        }
      }

      setIsPasswordRecoveryMode(false);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Failed to update password.');
      setIsLoading(false);
      return false;
    }
  };

  const signOut = async () => {
    // While still signed in: stop this device receiving this customer's push notifications.
    await Promise.race([
      removeDeviceSubscription().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    try {
      setCurrentUser(null);
      setPendingOAuthUser(null);
      setHasPromptedDeliveryDate(false);
      setIsPasswordRecoveryMode(false);

      clearRecoveryProof();
      await clearEphemeralSessionMarker();

      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);

      if (isSupabaseConfigured()) {
        // The server is asked to end the session, but the device never waits on the
        // network to forget it: on a slow connection the stored session used to survive,
        // so the next person to open the app on this device was signed in.
        await Promise.race([
          supabase.auth.signOut(),
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]).catch((e) => {
          console.warn('Supabase signOut notice:', e);
        });
        await AsyncStorage.removeItem(SUPABASE_AUTH_STORAGE_KEY).catch(() => {});
      }
    } catch (err) {
      console.warn('Error clearing stored session:', err);
      setCurrentUser(null);
      setPendingOAuthUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isLoading,
        error,
        domainError,
        otpSentEmail,
        pendingOtpData,
        pendingOAuthUser,
        isPasswordRecoveryMode,
        recoveryEmail,
        verifyDomainAndSendOtp,
        sendPin,
        verifyPin,
        completeRegistration,
        completeStaffRegistration,
        signInWithPassword,
        signInWithSocial,
        updateDropoffFloor,
        updateDeliveryPoint,
        updateUserProfile,
        changePassword,
        forgotPassword,
        verifyRecoveryOtp,
        resetUserPassword,
        clearPasswordRecoveryMode,
        clearPendingOAuthUser,
        signOut,
        clearErrors,
        hasPromptedDeliveryDate,
        markDeliveryDatePrompted,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
