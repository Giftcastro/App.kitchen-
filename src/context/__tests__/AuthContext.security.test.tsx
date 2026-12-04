/**
 * Security tests for sign-in and onboarding: forgot password, reset links, Google sign-in,
 * staff invitations and sign-out. The database rules themselves are tested by
 * supabase/audit/v19_onboarding_tests.sql; these cover what the app does with them.
 */
import React from 'react';
import { Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { AuthProvider, useAuth } from '../AuthContext';
import { supabase } from '../../config/supabase';
import { clearRecoveryProof, isRecoveryProven, markRecoveryProven } from '../../utils/recoveryProof';
import { EPHEMERAL_SESSION_KEY, resetEphemeralRuntimeForTests } from '../../utils/sessionPersistence';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const mockLink: { initialUrl: string | null; listener: ((e: { url: string }) => void) | null } = {
  initialUrl: null,
  listener: null,
};
jest.mock('expo-linking', () => ({
  createURL: (path: string) => `kitchenco://${path}`,
  getInitialURL: jest.fn(() => Promise.resolve(mockLink.initialUrl)),
  addEventListener: jest.fn((_event: string, cb: (e: { url: string }) => void) => {
    mockLink.listener = cb;
    return { remove: jest.fn() };
  }),
}));

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('../../services/pushShared', () => ({ removeDeviceSubscription: jest.fn().mockResolvedValue(undefined) }));

jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => true,
  SUPABASE_AUTH_STORAGE_KEY: '@kitchen_co_sb_auth_token',
  supabase: {
    auth: {
      getSession: jest.fn(),
      getUser: jest.fn(),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
      verifyOtp: jest.fn(),
      signInWithOtp: jest.fn(),
      signInWithOAuth: jest.fn(),
      signInWithPassword: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      exchangeCodeForSession: jest.fn(),
      setSession: jest.fn(),
      updateUser: jest.fn(),
      signOut: jest.fn(),
    },
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

const WebBrowser = require('expo-web-browser');
const AsyncStorage = require('@react-native-async-storage/async-storage');

const PROFILE_KEY = '@kitchen_co_user_profile';
const SESSION_KEY = '@kitchen_co_sb_auth_token';
const UID = '11111111-1111-4111-8111-111111111111';
const USER = { id: UID, email: 'person@example.com', app_metadata: { provider: 'email' }, user_metadata: {} };
const GOOGLE_USER = {
  id: UID,
  email: 'person@gmail.example',
  app_metadata: { provider: 'google' },
  user_metadata: { full_name: 'Google Person', role: 'admin' },
};
const CUSTOMER = { id: UID, role: 'user', company_id: 'company-1', full_name: 'Database Person', companies: { name: 'Test Co' } };
const UNFINISHED = { id: UID, role: 'user', company_id: null };
const TOKEN = `ykcinv_${'ab'.repeat(24)}`;

const mockAuth = supabase.auth as unknown as Record<string, jest.Mock>;

let auth: ReturnType<typeof useAuth>;
const Capture = () => {
  auth = useAuth();
  return null;
};

const mount = async () => {
  await act(async () => {
    renderer.create(
      <AuthProvider>
        <Capture />
      </AuthProvider>
    );
  });
};

let upsert: jest.Mock;
const setProfile = (profile: unknown) => {
  upsert = jest.fn().mockResolvedValue({ error: null });
  (supabase.from as jest.Mock).mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: profile, error: null }),
        single: async () => ({ data: profile, error: profile ? null : { message: 'no rows' } }),
      }),
    }),
    upsert,
  });
};

const signedInAs = (user: unknown) => {
  mockAuth.getSession.mockResolvedValue({ data: { session: user ? { user } : null } });
  mockAuth.getUser.mockResolvedValue(
    user ? { data: { user }, error: null } : { data: { user: null }, error: { name: 'AuthSessionMissingError', status: 400 } }
  );
};

const openLink = async (url: string) => {
  await act(async () => {
    mockLink.listener?.({ url });
  });
};

const asWeb = (pathname: string, search = '') => {
  jest.replaceProperty(Platform, 'OS', 'web');
  (globalThis as any).window = globalThis;
  (globalThis as any).location = {
    origin: 'https://app.example.co.za',
    pathname,
    href: `https://app.example.co.za${pathname}${search}`,
  };
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  delete (globalThis as any).location;
  await AsyncStorage.clear();
  clearRecoveryProof();
  resetEphemeralRuntimeForTests();
  (globalThis as any).sessionStorage?.clear?.();
  mockLink.initialUrl = null;
  mockLink.listener = null;
  signedInAs(null);
  setProfile(null);
  mockAuth.signOut.mockResolvedValue({ error: null });
  mockAuth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('forgot password', () => {
  it('sends nothing for something that is not an email', async () => {
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.forgotPassword('not-an-email');
    });
    expect(ok).toBe(false);
    expect(mockAuth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('asks the server to email a reset for the tidied address', async () => {
    mockAuth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await mount();
    let ok = false;
    await act(async () => {
      ok = await auth.forgotPassword('  Person@Example.com ');
    });
    expect(ok).toBe(true);
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith('person@example.com', {
      redirectTo: 'kitchenco://reset-password',
    });
  });

  it('answers the same way whether or not the account exists', async () => {
    // Supabase returns success for unknown emails; the app must not add its own lookup.
    mockAuth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await mount();
    await act(async () => {
      await auth.forgotPassword('nobody@example.com');
    });
    expect(supabase.from).not.toHaveBeenCalled();
    expect(auth.error).toBeNull();
  });

  it('reports a failure from the server', async () => {
    mockAuth.resetPasswordForEmail.mockResolvedValue({ data: null, error: { message: 'Email rate limit exceeded' } });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.forgotPassword('person@example.com');
    });
    expect(ok).toBe(false);
    expect(auth.error).toContain('rate limit');
  });

  it('rejects a recovery code of the wrong length without asking the server', async () => {
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.verifyRecoveryOtp('person@example.com', '123456');
    });
    expect(ok).toBe(false);
    expect(mockAuth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.isPasswordRecoveryMode).toBe(false);
  });

  it('does not open the new-password form for a wrong code', async () => {
    mockAuth.verifyOtp.mockResolvedValue({ data: { user: null }, error: { message: 'Token has expired or is invalid' } });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.verifyRecoveryOtp('person@example.com', '12345678');
    });
    expect(ok).toBe(false);
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(isRecoveryProven()).toBe(false);
  });

  it('checks the code as a recovery code for that email only', async () => {
    mockAuth.verifyOtp.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await act(async () => {
      await auth.verifyRecoveryOtp(' Person@Example.com', '12345678');
    });
    expect(mockAuth.verifyOtp).toHaveBeenCalledWith({ email: 'person@example.com', token: '12345678', type: 'recovery' });
    expect(auth.isPasswordRecoveryMode).toBe(true);
    expect(auth.currentUser).toBeNull();
  });
});

describe('setting a new password', () => {
  const verifyCode = async () => {
    mockAuth.verifyOtp.mockResolvedValue({ data: { user: USER }, error: null });
    await act(async () => {
      await auth.verifyRecoveryOtp('person@example.com', '12345678');
    });
  };
  const setNewPassword = async (password = 'N3w-Password!') => {
    let ok = false;
    await act(async () => {
      ok = await auth.resetUserPassword(password);
    });
    return ok;
  };

  it('refuses when no reset link or code was confirmed', async () => {
    // A signed-in session alone must never be enough to change the password here.
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
    expect(await setNewPassword()).toBe(false);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
    expect(auth.error).toMatch(/expired or was already used/);
  });

  it('refuses a password shorter than 8 characters', async () => {
    await mount();
    await verifyCode();
    expect(await setNewPassword('short')).toBe(false);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('updates the password after a confirmed code and signs the customer in from the database', async () => {
    setProfile(CUSTOMER);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await verifyCode();
    expect(await setNewPassword()).toBe(true);
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: 'N3w-Password!' });
    expect(auth.currentUser).toMatchObject({ id: UID, role: 'user', fullName: 'Database Person' });
    expect(auth.isPasswordRecoveryMode).toBe(false);
  });

  it('lets one confirmed code change the password once only', async () => {
    setProfile(CUSTOMER);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await verifyCode();
    expect(await setNewPassword()).toBe(true);
    expect(await setNewPassword('An0ther-Password!')).toBe(false);
    expect(mockAuth.updateUser).toHaveBeenCalledTimes(1);
  });

  it('keeps an unfinished registration out after a reset', async () => {
    setProfile(UNFINISHED);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await verifyCode();
    expect(await setNewPassword()).toBe(false);
    expect(mockAuth.signOut).toHaveBeenCalled();
    expect(auth.currentUser).toBeNull();
  });

  it('reports it when the server refuses the new password', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: { user: null }, error: { message: 'Password is known to be weak' } });
    await mount();
    await verifyCode();
    expect(await setNewPassword()).toBe(false);
    expect(auth.error).toContain('weak');
    expect(auth.currentUser).toBeNull();
  });
});

describe('links that open the app (phone)', () => {
  it('ignores a link carrying ready-made session tokens', async () => {
    // Otherwise anyone could send a link that signs this device into their account.
    await mount();
    await openLink('kitchenco://auth/callback#access_token=attacker-token&refresh_token=attacker-refresh');
    await openLink('kitchenco://reset-password#access_token=attacker-token&refresh_token=attacker-refresh&type=recovery');
    expect(mockAuth.setSession).not.toHaveBeenCalled();
    expect(auth.currentUser).toBeNull();
    expect(auth.isPasswordRecoveryMode).toBe(false);
  });

  it('does not open the new-password form for a reset link with no code', async () => {
    await mount();
    await openLink('kitchenco://reset-password');
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(auth.error).toMatch(/expired or was already used/);
  });

  it('does not open the new-password form when the server rejects the code', async () => {
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'invalid flow state' } });
    await mount();
    await openLink('kitchenco://reset-password?code=used-or-forged');
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(isRecoveryProven()).toBe(false);
  });

  it('opens the new-password form for a reset link the server accepts', async () => {
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: USER, session: { user: USER } }, error: null });
    await mount();
    await openLink('kitchenco://reset-password?code=good-code');
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith('good-code');
    expect(auth.isPasswordRecoveryMode).toBe(true);
    expect(auth.recoveryEmail).toBe('person@example.com');
    expect(auth.currentUser).toBeNull();
  });

  it('ignores links that are neither a reset nor a sign-in return', async () => {
    await mount();
    await openLink('kitchenco://orders?code=abc');
    expect(mockAuth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
});

describe('reset address in a browser', () => {
  it('does not offer a password change to a signed-in browser that simply opens the address', async () => {
    asWeb('/auth/reset-password');
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(auth.currentUser?.id).toBe(UID);
  });

  it('does not trust "type=recovery" typed into any address', async () => {
    asWeb('/home', '?type=recovery');
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
    expect(auth.isPasswordRecoveryMode).toBe(false);
    let ok = true;
    await act(async () => {
      ok = await auth.resetUserPassword('N3w-Password!');
    });
    expect(ok).toBe(false);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('says so when a reset link has expired', async () => {
    asWeb('/auth/reset-password', '?type=recovery&error=access_denied&error_code=otp_expired');
    await mount();
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(auth.error).toMatch(/expired or was already used/);
  });

  it('opens the new-password form once the server has confirmed the link', async () => {
    asWeb('/auth/reset-password', '?type=recovery');
    signedInAs(USER);
    setProfile(CUSTOMER);
    markRecoveryProven(); // what the Supabase client reports after checking the link's code
    await mount();
    expect(auth.isPasswordRecoveryMode).toBe(true);
    expect(auth.recoveryEmail).toBe('person@example.com');
    expect(auth.currentUser).toBeNull();
  });
});

describe('sign in with Google', () => {
  it('in a browser, sends the person to Google and back to this site only', async () => {
    asWeb('/auth/login');
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://accounts.google.example' }, error: null });
    await mount();
    await act(async () => {
      await auth.signInWithSocial('google');
    });
    const [{ provider, options }] = mockAuth.signInWithOAuth.mock.calls[0];
    expect(provider).toBe('google');
    expect(options.redirectTo).toBe('https://app.example.co.za/auth/callback');
    expect(options.skipBrowserRedirect).toBe(false);
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  });

  it('on a phone, opens the sign-in page and finishes with the single-use code', async () => {
    setProfile(CUSTOMER);
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/authorize' }, error: null });
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'success', url: 'kitchenco://auth/callback?code=one-time' });
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: GOOGLE_USER, session: { user: GOOGLE_USER } }, error: null });
    await mount();
    let ok = false;
    await act(async () => {
      ok = await auth.signInWithSocial('google');
    });
    expect(ok).toBe(true);
    expect(mockAuth.signInWithOAuth.mock.calls[0][0].options.skipBrowserRedirect).toBe(true);
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith('https://auth.example/authorize', 'kitchenco://auth/callback');
    expect(mockAuth.exchangeCodeForSession).toHaveBeenCalledWith('one-time');
    expect(auth.currentUser?.id).toBe(UID);
  });

  it('takes the role from the database, never from what Google or the account says', async () => {
    setProfile(CUSTOMER);
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/authorize' }, error: null });
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'success', url: 'kitchenco://auth/callback?code=one-time' });
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: GOOGLE_USER, session: { user: GOOGLE_USER } }, error: null });
    await mount();
    await act(async () => {
      await auth.signInWithSocial('google');
    });
    expect(GOOGLE_USER.user_metadata.role).toBe('admin');
    expect(auth.currentUser?.role).toBe('user');
  });

  it('sends a first-time Google account to finish its details instead of into the app', async () => {
    setProfile(UNFINISHED);
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/authorize' }, error: null });
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'success', url: 'kitchenco://auth/callback?code=one-time' });
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: GOOGLE_USER, session: { user: GOOGLE_USER } }, error: null });
    await mount();
    await act(async () => {
      await auth.signInWithSocial('google');
    });
    expect(auth.currentUser).toBeNull();
    expect(auth.pendingOAuthUser).toMatchObject({ id: UID, email: 'person@gmail.example', fullName: 'Google Person', provider: 'google' });
  });

  it('signs nobody in when the person closes the Google window', async () => {
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/authorize' }, error: null });
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'cancel' });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.signInWithSocial('google');
    });
    expect(ok).toBe(false);
    expect(mockAuth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(auth.currentUser).toBeNull();
    expect(auth.error).toBeNull();
  });

  it('signs nobody in when the returned code is refused', async () => {
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/authorize' }, error: null });
    WebBrowser.openAuthSessionAsync.mockResolvedValue({ type: 'success', url: 'kitchenco://auth/callback?code=forged' });
    mockAuth.exchangeCodeForSession.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'invalid' } });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.signInWithSocial('google');
    });
    expect(ok).toBe(false);
    expect(auth.currentUser).toBeNull();
    expect(auth.error).toMatch(/not completed/);
  });

  it('reports a provider that is switched off', async () => {
    mockAuth.signInWithOAuth.mockResolvedValue({ data: { url: null }, error: { message: 'Unsupported provider: provider is not enabled' } });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.signInWithSocial('apple');
    });
    expect(ok).toBe(false);
    expect(auth.error).toContain('not enabled');
  });
});

describe('sign in with a password', () => {
  it('lets nobody in with wrong details and does not say which part was wrong', async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ data: { user: null }, error: { message: 'Invalid login credentials' } });
    await mount();
    let ok = true;
    await act(async () => {
      ok = await auth.signInWithPassword('person@example.com', 'wrong-password');
    });
    expect(ok).toBe(false);
    expect(auth.currentUser).toBeNull();
    expect(auth.error).toBe('Invalid login credentials');
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('gives the role stored in the database', async () => {
    setProfile({ ...CUSTOMER, role: 'chef', company_id: null });
    mockAuth.signInWithPassword.mockResolvedValue({ data: { user: { ...USER, user_metadata: { role: 'admin' } } }, error: null });
    await mount();
    await act(async () => {
      await auth.signInWithPassword(' Person@Example.com ', 'Correct-Horse-1!');
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({ email: 'person@example.com', password: 'Correct-Horse-1!' });
    expect(auth.currentUser?.role).toBe('chef');
  });
});

describe('customer details step', () => {
  it('saves the email the server confirmed, not the one typed into the form', async () => {
    setProfile(null);
    signedInAs(USER);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await act(async () => {
      await auth.completeRegistration({
        fullName: 'New Person',
        password: 'Str0ng-Password!',
        companyId: '22222222-2222-4222-8222-222222222222',
        companyName: 'Test Co',
        locationName: 'Site One',
        phoneNumber: '071 000 0000',
        email: 'someone.else@example.com',
      });
    });
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: UID, email: 'person@example.com', role: 'user' });
    expect(auth.currentUser?.email).toBe('person@example.com');
  });

  it('never sends a staff role, whatever the form holds', async () => {
    setProfile(null);
    signedInAs(USER);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await act(async () => {
      await auth.completeRegistration({
        fullName: 'New Person',
        password: 'Str0ng-Password!',
        companyId: '22222222-2222-4222-8222-222222222222',
        companyName: 'Test Co',
        locationName: 'Site One',
        phoneNumber: '071 000 0000',
        email: 'person@example.com',
        ...({ role: 'admin' } as object),
      });
    });
    expect(upsert.mock.calls[0][0].role).toBe('user');
    expect(mockAuth.updateUser.mock.calls[0][0].data).not.toHaveProperty('role');
  });
});

describe('joining as staff with an invitation', () => {
  const DETAILS = { fullName: 'New Chef', phoneNumber: '071 000 0000', password: 'Str0ng-Password!', inviteToken: TOKEN };
  const join = async () => {
    let failure: Error | null = null;
    await act(async () => {
      await auth.completeStaffRegistration(DETAILS).catch((e: Error) => {
        failure = e;
      });
    });
    return failure as Error | null;
  };

  beforeEach(() => {
    signedInAs(USER);
    mockAuth.updateUser.mockResolvedValue({ data: { user: USER }, error: null });
  });

  it('needs a confirmed sign-in first', async () => {
    signedInAs(null);
    await mount();
    expect((await join())?.message).toMatch(/verification has expired/);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('lets the database decide, and passes it the invitation unchanged', async () => {
    setProfile({ id: UID, role: 'chef', company_id: null, full_name: 'New Chef' });
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'chef', error: null });
    await mount();
    expect(await join()).toBeNull();
    expect(supabase.rpc).toHaveBeenCalledWith('redeem_staff_invite', {
      p_token: TOKEN,
      p_full_name: 'New Chef',
      p_phone: '071 000 0000',
    });
    expect(auth.currentUser?.role).toBe('chef');
  });

  it('never sends a role of its own', async () => {
    setProfile({ id: UID, role: 'chef', company_id: null });
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'chef', error: null });
    await mount();
    await join();
    expect(Object.keys((supabase.rpc as jest.Mock).mock.calls[0][1])).toEqual(['p_token', 'p_full_name', 'p_phone']);
    expect(upsert).not.toHaveBeenCalled();
    expect(JSON.stringify(mockAuth.updateUser.mock.calls[0][0])).not.toContain('role');
  });

  it('keeps the person out when the invitation is refused', async () => {
    setProfile(UNFINISHED);
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'invalid: This invitation is not valid.', error: null });
    await mount();
    expect((await join())?.message).toBe('This invitation is not valid.');
    expect(auth.currentUser).toBeNull();
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
  });

  it('does not believe a "success" answer if the database row is still a customer', async () => {
    setProfile(UNFINISHED);
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'admin', error: null });
    await mount();
    expect((await join())?.message).toMatch(/could not be confirmed/);
    expect(auth.currentUser).toBeNull();
  });

  it('does not use the invitation when the password could not be set', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: { user: null }, error: { message: 'Password too weak' } });
    await mount();
    expect((await join())?.message).toContain('too weak');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('reports the wait when too many invitations were tried', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: { message: 'Too many attempts. Wait 15 minutes and ask an admin for a new invitation.' } });
    await mount();
    expect((await join())?.message).toMatch(/Too many attempts/);
    expect(auth.currentUser).toBeNull();
  });
});

describe('sign out', () => {
  it('forgets the session on this device even if the server never answers', async () => {
    signedInAs(USER);
    setProfile(CUSTOMER);
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: 'a', refresh_token: 'r' }));
    mockAuth.signOut.mockReturnValue(new Promise(() => {})); // a connection that hangs
    await mount();
    expect(auth.currentUser).not.toBeNull();
    await act(async () => {
      await auth.signOut();
    });
    expect(auth.currentUser).toBeNull();
    expect(await AsyncStorage.getItem(SESSION_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
  });

  it('asks the server to end the session', async () => {
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
    await act(async () => {
      await auth.signOut();
    });
    expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
  });

  it('drops a half-finished password reset', async () => {
    mockAuth.verifyOtp.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await act(async () => {
      await auth.verifyRecoveryOtp('person@example.com', '12345678');
    });
    await act(async () => {
      await auth.signOut();
    });
    expect(auth.isPasswordRecoveryMode).toBe(false);
    expect(isRecoveryProven()).toBe(false);
  });
});

describe('remember me', () => {
  const signIn = async (rememberMe: boolean) => {
    setProfile(CUSTOMER);
    mockAuth.signInWithPassword.mockResolvedValue({ data: { user: USER }, error: null });
    await mount();
    await act(async () => {
      await auth.signInWithPassword('person@example.com', 'Correct-Horse-1!', rememberMe);
    });
    expect(auth.currentUser?.id).toBe(UID);
  };

  // The app closed and opened again: a new process, with the session still in storage.
  const relaunch = async () => {
    resetEphemeralRuntimeForTests();
    jest.clearAllMocks();
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: 'a', refresh_token: 'r' }));
    signedInAs(USER);
    setProfile(CUSTOMER);
    mockAuth.signOut.mockResolvedValue({ error: null });
    await mount();
  };

  it('unchecked: keeps no copy of the profile on the device', async () => {
    await signIn(false);
    expect(await AsyncStorage.getItem(PROFILE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY)).toBe('1');
  });

  it('unchecked: the next launch signs the person out and ends the session on the server', async () => {
    await signIn(false);
    await relaunch();
    expect(auth.currentUser).toBeNull();
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mockAuth.getSession).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(SESSION_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY)).toBeNull();
  });

  it('checked: the next launch keeps the person signed in', async () => {
    await signIn(true);
    expect(await AsyncStorage.getItem(PROFILE_KEY)).not.toBeNull();
    await relaunch();
    expect(auth.currentUser?.id).toBe(UID);
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });

  it('a sign-in-looking address cannot bring back a temporary session in a reopened browser', async () => {
    asWeb('/auth/callback', '?code=attacker-chosen');
    await AsyncStorage.setItem(EPHEMERAL_SESSION_KEY, '1');
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
    expect(auth.currentUser).toBeNull();
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('signing out forgets the temporary marker', async () => {
    await signIn(false);
    await act(async () => {
      await auth.signOut();
    });
    expect(await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY)).toBeNull();
  });
});

describe('editing account details', () => {
  let update: jest.Mock;
  let eq: jest.Mock;
  const withProfileUpdate = (error: { message: string } | null) => {
    eq = jest.fn().mockResolvedValue({ error });
    update = jest.fn(() => ({ eq }));
    (supabase.from as jest.Mock).mockReturnValue({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: CUSTOMER, error: null }) }) }),
      update,
    });
  };

  beforeEach(async () => {
    signedInAs(USER);
    setProfile(CUSTOMER);
    mockAuth.updateUser.mockResolvedValue({ data: {}, error: null });
    await mount();
  });

  it("writes only the tidied name and phone, to the person's own row", async () => {
    withProfileUpdate(null);
    let res: { ok: boolean } = { ok: false };
    await act(async () => {
      res = await auth.updateUserProfile({ fullName: '  New Name ', phoneNumber: ' 082 123 4567 ' });
    });
    expect(res.ok).toBe(true);
    expect(update).toHaveBeenCalledWith({ full_name: 'New Name', phone_number: '082 123 4567' });
    expect(eq).toHaveBeenCalledWith('id', UID);
    expect(auth.currentUser?.fullName).toBe('New Name');
    expect(auth.currentUser?.role).toBe('user');
  });

  it('keeps the old details and says why when the database refuses', async () => {
    withProfileUpdate({ message: 'violates check constraint' });
    let res: { ok: boolean; error?: string } = { ok: true };
    await act(async () => {
      res = await auth.updateUserProfile({ fullName: 'Refused Name' });
    });
    expect(res).toEqual({ ok: false, error: 'violates check constraint' });
    expect(auth.currentUser?.fullName).toBe('Database Person');
  });
});

describe('changing the password while signed in', () => {
  const CURRENT = 'Correct-Horse-1!';
  const NEXT = 'Correct-Horse-2!';
  const change = async (current: string, next: string) => {
    let res: { ok: boolean; error?: string } = { ok: false };
    await act(async () => {
      res = await auth.changePassword(current, next);
    });
    return res;
  };

  beforeEach(async () => {
    signedInAs(USER);
    setProfile(CUSTOMER);
    await mount();
  });

  it('refuses without the current password and never asks the server', async () => {
    expect(await change('', NEXT)).toEqual({ ok: false, error: 'Enter your current password.' });
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('refuses a password shorter than 8 characters without asking the server', async () => {
    expect((await change(CURRENT, 'Short1!')).ok).toBe(false);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('refuses a new password that is the same as the current one', async () => {
    expect((await change(CURRENT, CURRENT)).ok).toBe(false);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it('lets the auth server check the current password, then signs out every other device', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: {}, error: null });
    expect((await change(CURRENT, NEXT)).ok).toBe(true);
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: NEXT, current_password: CURRENT });
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: 'others' });
    expect(auth.currentUser?.id).toBe(UID);
  });

  it('says plainly when the current password is wrong and signs nobody out', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid credentials' } });
    expect(await change('Wrong-Guess-1!', NEXT)).toEqual({ ok: false, error: 'Your current password is incorrect.' });
    expect(mockAuth.signOut).not.toHaveBeenCalled();
    expect(auth.currentUser?.id).toBe(UID);
  });

  it('asks for a fresh sign-in when the server wants the person to prove who they are again', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: {}, error: { code: 'reauthentication_needed', message: 'reauth' } });
    expect((await change(CURRENT, NEXT)).error).toMatch(/sign out and sign in again/);
  });

  it('reports any other refusal from the server', async () => {
    mockAuth.updateUser.mockResolvedValue({ data: {}, error: { message: 'Password is known to be weak' } });
    expect(await change(CURRENT, NEXT)).toEqual({ ok: false, error: 'Password is known to be weak' });
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });
});
