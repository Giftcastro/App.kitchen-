import { Platform } from 'react-native';
import {
  buildInviteLink,
  extractInviteToken,
  getPendingInvite,
  setPendingInvite,
  staffInviteState,
  takeInviteFromOpeningLink,
  StaffInvite,
} from '../staffInvite';

jest.mock('expo-linking', () => ({ createURL: () => 'kitchenco://', getInitialURL: jest.fn(async () => null) }));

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

  it('takes only the invitation out of pasted text, never anything around it', () => {
    const pasted = `<script>alert(1)</script> ${TOKEN}'; DROP TABLE profiles;-- javascript:alert(1)`;
    expect(extractInviteToken(pasted)).toBe(TOKEN);
    expect(extractInviteToken(`ykcinv_${'G'.repeat(48)}`)).toBeNull();
    expect(extractInviteToken(`YKCINV_${'a1'.repeat(24)}`)).toBeNull();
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

describe('invitation links in a browser', () => {
  let replaceState: jest.Mock;

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    replaceState = jest.fn();
    (globalThis as any).window = globalThis;
    (globalThis as any).location = {
      origin: 'https://app.example.co.za',
      pathname: '/auth/login',
      search: '',
      hash: `#invite=${TOKEN}`,
    };
    (globalThis as any).history = { state: null, replaceState };
    setPendingInvite(null);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as any).location;
    delete (globalThis as any).history;
  });

  it('carries the invitation after "#", which browsers never send to a server', () => {
    const link = buildInviteLink(TOKEN);
    expect(link).toBe(`https://app.example.co.za/#invite=${TOKEN}`);
    expect(new URL(link).search).toBe('');
    expect(new URL(link).pathname).toBe('/');
  });

  it('reads the invitation and removes it from the address bar straight away', async () => {
    expect(await takeInviteFromOpeningLink()).toBe(TOKEN);
    expect(getPendingInvite()).toBe(TOKEN);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState.mock.calls[0][2]).toBe('/auth/login');
    expect(replaceState.mock.calls[0][2]).not.toContain('ykcinv_');
  });

  it('leaves the address alone when there is no invitation in it', async () => {
    (globalThis as any).location.hash = '#access_token=abc';
    expect(await takeInviteFromOpeningLink()).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
