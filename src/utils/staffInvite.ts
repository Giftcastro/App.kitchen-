/**
 * Staff invitation links. The invitation travels in the part of the link after
 * "#", which browsers never send to any server, and it is removed from the
 * address bar as soon as the app has read it. It only works for one email
 * address, once, within 5 minutes (enforced by the database, migration v14).
 */
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

export interface StaffInvite {
  id: string;
  email: string;
  role: 'chef' | 'admin';
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

export type StaffInviteState = 'waiting' | 'used' | 'expired' | 'cancelled';

export const staffInviteState = (invite: StaffInvite, now: number = Date.now()): StaffInviteState =>
  invite.usedAt
    ? 'used'
    : invite.revokedAt
    ? 'cancelled'
    : new Date(invite.expiresAt).getTime() <= now
    ? 'expired'
    : 'waiting';

const TOKEN_PATTERN = /ykcinv_[0-9a-f]{48}/;

/** Finds an invitation in a pasted link or code. Returns null if there is none. */
export const extractInviteToken = (text: string | null | undefined): string | null =>
  (String(text || '').match(TOKEN_PATTERN) || [null])[0];

/** The link an admin shares. On the web it opens this same site. */
export function buildInviteLink(token: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/#invite=${token}`;
  }
  return `${Linking.createURL('/')}#invite=${token}`;
}

let pendingInvite: string | null = null;

export const getPendingInvite = (): string | null => pendingInvite;
export const setPendingInvite = (token: string | null): void => {
  pendingInvite = token;
};

/** Reads an invitation from the link that opened the app, then removes it from the address bar. */
export async function takeInviteFromOpeningLink(): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const token = extractInviteToken(window.location.hash);
    if (token) {
      pendingInvite = token;
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
    return pendingInvite;
  }
  try {
    const token = extractInviteToken(await Linking.getInitialURL());
    if (token) pendingInvite = token;
  } catch {
    // No opening link.
  }
  return pendingInvite;
}
