import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AuthProvider, useAuth } from '../AuthContext';
import { supabase } from '../../config/supabase';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-linking', () => ({
  createURL: (path: string) => `kitchenco://${path}`,
  getInitialURL: jest.fn().mockResolvedValue(null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
      verifyOtp: jest.fn(),
    },
    from: jest.fn(),
  },
}));

const USER = { id: 'user-1', email: 'person@example.com', app_metadata: { provider: 'email' }, user_metadata: {} };

// What the sign-up trigger stores before a person has chosen a company.
const NEW_PROFILE = { id: 'user-1', role: 'user', company_id: null, location_name: 'Corporate Campus' };

let auth: ReturnType<typeof useAuth>;
const Capture = () => {
  auth = useAuth();
  return null;
};

const setProfile = (profile: unknown) => {
  (supabase.from as jest.Mock).mockReturnValue({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile }) }) }),
  });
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

const enterCode = async (code = '12345678') => {
  let result = false;
  await act(async () => {
    result = await auth.verifyPin('person@example.com', code);
  });
  return result;
};

describe('email code sign-in routing', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await require('@react-native-async-storage/async-storage').clear();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
    (supabase.auth.verifyOtp as jest.Mock).mockResolvedValue({ data: { user: USER }, error: null });
  });

  it('keeps a new user out of the app until they choose a company', async () => {
    setProfile(NEW_PROFILE);
    await mount();
    expect(await enterCode()).toBe(true);
    expect(auth.currentUser).toBeNull();
  });

  it('keeps a user with no profile row out of the app', async () => {
    setProfile(null);
    await mount();
    expect(await enterCode()).toBe(true);
    expect(auth.currentUser).toBeNull();
  });

  it('does not treat a new user as registered when the app restarts mid sign-up', async () => {
    setProfile(NEW_PROFILE);
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: USER } } });
    await mount();
    expect(auth.currentUser).toBeNull();
  });

  it('signs a returning customer straight in', async () => {
    setProfile({
      id: 'user-1',
      role: 'user',
      company_id: 'company-1',
      full_name: 'Returning Person',
      location_name: 'Site One',
      companies: { name: 'Test Co' },
    });
    await mount();
    expect(await enterCode()).toBe(true);
    expect(auth.currentUser?.email).toBe('person@example.com');
    expect(auth.currentUser?.companyId).toBe('company-1');
  });

  it.each(['admin', 'chef'])('signs a returning %s without a company straight in', async (role) => {
    setProfile({ id: 'user-1', role, company_id: null, location_name: 'Kitchen' });
    await mount();
    expect(await enterCode()).toBe(true);
    expect(auth.currentUser?.role).toBe(role);
  });

  it('lets nobody in with a wrong code', async () => {
    setProfile(NEW_PROFILE);
    (supabase.auth.verifyOtp as jest.Mock).mockResolvedValue({ data: { user: null }, error: { message: 'bad code' } });
    await mount();
    expect(await enterCode()).toBe(false);
    expect(auth.currentUser).toBeNull();
  });

  it('rejects a code of the wrong length without calling the server', async () => {
    setProfile(NEW_PROFILE);
    await mount();
    expect(await enterCode('123456')).toBe(false);
    expect(supabase.auth.verifyOtp).not.toHaveBeenCalled();
  });
});
