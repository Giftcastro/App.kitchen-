/**
 * Admin role and suspension changes, and staff invitations, as the app calls them.
 * The database refuses what is not allowed; the app must notice and never report a
 * change that did not happen.
 */
import {
  adminToggleUserSuspendInDb,
  adminUpdateUserRoleInDb,
  createStaffInviteInDb,
  redeemStaffInviteInDb,
  revokeStaffInviteInDb,
} from '../supabaseDataService';
import { supabase } from '../../config/supabase';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { from: jest.fn(), rpc: jest.fn(), auth: { getUser: jest.fn(), getSession: jest.fn() } },
}));

const TARGET = '33333333-3333-4333-8333-333333333333';

let updatePayload: any;
const answerUpdateWith = (result: { data: unknown; error: unknown }) => {
  (supabase.from as jest.Mock).mockImplementation((table: string) => ({
    update: (payload: any) => {
      updatePayload = { table, ...payload };
      return { eq: (_col: string, _id: string) => ({ select: async () => result }) };
    },
  }));
};

beforeEach(() => {
  jest.clearAllMocks();
  updatePayload = null;
});

describe('changing a role from the Users screen', () => {
  it('reports success only when the database returns the changed row', async () => {
    answerUpdateWith({ data: [{ id: TARGET, role: 'chef' }], error: null });
    expect(await adminUpdateUserRoleInDb(TARGET, 'chef')).toBe(true);
    expect(updatePayload).toMatchObject({ table: 'profiles', role: 'chef' });
  });

  it('reports failure when the database silently changed nothing', async () => {
    // What row-level security does to a caller who is not an active admin: no error, no rows.
    answerUpdateWith({ data: [], error: null });
    expect(await adminUpdateUserRoleInDb(TARGET, 'admin')).toBe(false);
  });

  it('reports failure when the database refuses', async () => {
    answerUpdateWith({ data: null, error: { code: '42501', message: 'You cannot change your own role or suspension.' } });
    expect(await adminUpdateUserRoleInDb(TARGET, 'user')).toBe(false);
  });

  it('reports failure if the saved role is not the one asked for', async () => {
    answerUpdateWith({ data: [{ id: TARGET, role: 'user' }], error: null });
    expect(await adminUpdateUserRoleInDb(TARGET, 'admin')).toBe(false);
  });

  it('sends nothing without a target account', async () => {
    expect(await adminUpdateUserRoleInDb('', 'admin')).toBe(false);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('changes only the role', async () => {
    answerUpdateWith({ data: [{ id: TARGET, role: 'chef' }], error: null });
    await adminUpdateUserRoleInDb(TARGET, 'chef');
    expect(Object.keys(updatePayload).sort()).toEqual(['role', 'table', 'updated_at']);
  });
});

describe('suspending an account', () => {
  it('reports success only when the database returns the changed row', async () => {
    answerUpdateWith({ data: [{ id: TARGET, is_suspended: true }], error: null });
    expect(await adminToggleUserSuspendInDb(TARGET, true)).toBe(true);
  });

  it('reports failure when nothing changed', async () => {
    answerUpdateWith({ data: [], error: null });
    expect(await adminToggleUserSuspendInDb(TARGET, true)).toBe(false);
  });
});

describe('staff invitations', () => {
  it('asks the database to create the link; the app does not make one itself', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({
      data: { id: 'i1', token: `ykcinv_${'ab'.repeat(24)}`, email: 'chef@example.co.za', role: 'chef', expiresAt: '2026-11-16T10:05:00Z' },
      error: null,
    });
    const invite = await createStaffInviteInDb('chef@example.co.za', 'chef');
    expect(supabase.rpc).toHaveBeenCalledWith('create_staff_invite', { p_email: 'chef@example.co.za', p_role: 'chef' });
    expect(invite.token).toMatch(/^ykcinv_[0-9a-f]{48}$/);
  });

  it('passes on the reason when the database refuses to create one', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: { message: 'Only an administrator can invite staff' } });
    await expect(createStaffInviteInDb('chef@example.co.za', 'admin')).rejects.toThrow('Only an administrator can invite staff');
  });

  it('treats an answer with no link as a failure', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: {}, error: null });
    await expect(createStaffInviteInDb('chef@example.co.za', 'chef')).rejects.toThrow(/could not be created/);
  });

  it('accepts only "chef" or "admin" as a successful answer when joining', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'chef', error: null });
    await expect(redeemStaffInviteInDb('t', 'A B', '0710000000')).resolves.toBe('chef');
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'superuser', error: null });
    await expect(redeemStaffInviteInDb('t', 'A B', '0710000000')).rejects.toThrow();
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: null });
    await expect(redeemStaffInviteInDb('t', 'A B', '0710000000')).rejects.toThrow(/not valid/);
  });

  it('shows the database\'s plain reason for a refused invitation', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: 'invalid: This invitation is not valid. Ask an admin for a new one.', error: null });
    await expect(redeemStaffInviteInDb('t', 'A B', '0710000000')).rejects.toThrow(/^This invitation is not valid/);
  });

  it('counts a cancellation only when the database confirms it', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: true, error: null });
    expect(await revokeStaffInviteInDb('i1')).toBe(true);
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: false, error: null });
    expect(await revokeStaffInviteInDb('i1')).toBe(false);
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: { message: 'denied' } });
    expect(await revokeStaffInviteInDb('i1')).toBe(false);
  });
});
