import { extractInviteToken, staffInviteState, StaffInvite } from '../staffInvite';

jest.mock('expo-linking', () => ({ createURL: () => 'kitchenco://', getInitialURL: async () => null }));

const TOKEN = `ykcinv_${'a1'.repeat(24)}`;

describe('staff invitations', () => {
  it('finds the invitation in a link or a pasted code', () => {
    expect(extractInviteToken(`https://app.example.co.za/#invite=${TOKEN}`)).toBe(TOKEN);
    expect(extractInviteToken(`  ${TOKEN}  `)).toBe(TOKEN);
  });

  it('ignores anything that is not a whole invitation', () => {
    expect(extractInviteToken('ykcinv_1234')).toBeNull();
    expect(extractInviteToken('https://app.example.co.za/#access_token=abc')).toBeNull();
    expect(extractInviteToken(null)).toBeNull();
  });

  it('reports each invitation state', () => {
    const base: StaffInvite = {
      id: '1',
      email: 'chef@example.co.za',
      role: 'chef',
      createdAt: '2026-11-10T10:00:00Z',
      expiresAt: '2026-11-10T10:05:00Z',
      usedAt: null,
      revokedAt: null,
    };
    const at = (iso: string) => new Date(iso).getTime();
    expect(staffInviteState(base, at('2026-11-10T10:04:59Z'))).toBe('waiting');
    expect(staffInviteState(base, at('2026-11-10T10:05:00Z'))).toBe('expired');
    expect(staffInviteState({ ...base, usedAt: '2026-11-10T10:03:00Z' }, at('2026-11-10T11:00:00Z'))).toBe('used');
    expect(staffInviteState({ ...base, revokedAt: '2026-11-10T10:01:00Z' }, at('2026-11-10T10:02:00Z'))).toBe('cancelled');
  });
});
