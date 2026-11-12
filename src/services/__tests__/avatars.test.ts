jest.mock('../../config/supabase', () => ({ supabase: {}, isSupabaseConfigured: () => false }));

import {
  AVATAR_REMOVED,
  chooseAvatar,
  initialsFor,
  isStoredAvatar,
  sizedGooglePhoto,
} from '../avatars';

const GOOGLE = 'https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c';
const googleUser = { user_metadata: { avatar_url: GOOGLE } };
const STORED = '0b5c8a52-1111-2222-3333-444455556666/m1abc.jpg';

describe('chooseAvatar', () => {
  it('uses an uploaded photo over the Google one', () => {
    expect(chooseAvatar(STORED, googleUser)).toBe(STORED);
  });

  it('falls back to the Google photo when nothing is saved', () => {
    expect(chooseAvatar(null, googleUser)).toBe(GOOGLE);
  });

  it('shows initials after the customer removes their photo, even with Google', () => {
    expect(chooseAvatar(AVATAR_REMOVED, googleUser)).toBeUndefined();
  });

  it('ignores links that are not Google photos', () => {
    expect(chooseAvatar('https://example.com/me.jpg', { user_metadata: { avatar_url: 'https://evil.test/x.png' } })).toBeUndefined();
  });

  it('gives Apple and email accounts no photo until they upload one', () => {
    expect(chooseAvatar(null, { user_metadata: {} })).toBeUndefined();
  });
});

describe('avatar helpers', () => {
  it('asks Google for a 256 px photo', () => {
    expect(sizedGooglePhoto(GOOGLE)).toBe('https://lh3.googleusercontent.com/a/ACg8ocK123=s256-c');
    expect(sizedGooglePhoto('https://lh3.googleusercontent.com/a/xyz')).toBe('https://lh3.googleusercontent.com/a/xyz=s256-c');
  });

  it('recognises stored photo paths', () => {
    expect(isStoredAvatar(STORED)).toBe(true);
    expect(isStoredAvatar(GOOGLE)).toBe(false);
    expect(isStoredAvatar(AVATAR_REMOVED)).toBe(false);
  });

  it('builds initials from the name, else the email', () => {
    expect(initialsFor('Tamryn van der Louw')).toBe('TL');
    expect(initialsFor('', 'jo.smith@example.com')).toBe('JS');
    expect(initialsFor('', '')).toBe('?');
  });
});
