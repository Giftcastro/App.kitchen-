import { cachedAvatarUri, clearAvatarLinkCache, resolveAvatarUri } from '../avatars';

const mockCreateSignedUrl = jest.fn();
jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { storage: { from: () => ({ createSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args) }) } },
}));

const PHOTO = 'user-1/abc.jpg';

describe('profile photo links', () => {
  beforeEach(() => {
    clearAvatarLinkCache();
    mockCreateSignedUrl.mockReset();
    let n = 0;
    mockCreateSignedUrl.mockImplementation(async () => ({ data: { signedUrl: `https://cdn.example/signed-${++n}` }, error: null }));
  });
  afterEach(() => jest.useRealTimers());

  it('asks for a link once and reuses it, so the photo is not downloaded again on every screen', async () => {
    expect(cachedAvatarUri(PHOTO)).toBeUndefined();
    const first = await resolveAvatarUri(PHOTO);
    const second = await resolveAvatarUri(PHOTO);
    expect(second).toBe(first);
    expect(cachedAvatarUri(PHOTO)).toBe(first);
    expect(mockCreateSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('shares one request between several avatars shown together', async () => {
    const [a, b] = await Promise.all([resolveAvatarUri(PHOTO), resolveAvatarUri(PHOTO)]);
    expect(a).toBe(b);
    expect(mockCreateSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('gets a new link before the old one expires', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-16T08:00:00Z'));
    const first = await resolveAvatarUri(PHOTO);
    jest.setSystemTime(new Date('2026-11-17T07:30:00Z')); // 30 minutes before the 24 hour expiry
    expect(cachedAvatarUri(PHOTO)).toBeUndefined();
    expect(await resolveAvatarUri(PHOTO)).not.toBe(first);
  });

  it('does not remember a failure', async () => {
    mockCreateSignedUrl.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    expect(await resolveAvatarUri(PHOTO)).toBeUndefined();
    expect(await resolveAvatarUri(PHOTO)).toBe('https://cdn.example/signed-1');
  });

  it('gives a new photo its own link', async () => {
    const first = await resolveAvatarUri(PHOTO);
    expect(await resolveAvatarUri('user-1/new.jpg')).not.toBe(first);
  });

  it('answers at once for a Google photo and for no photo', () => {
    expect(cachedAvatarUri('https://lh3.googleusercontent.com/a/photo=s96-c')).toBe('https://lh3.googleusercontent.com/a/photo=s256-c');
    expect(cachedAvatarUri('none')).toBeUndefined();
    expect(cachedAvatarUri(undefined)).toBeUndefined();
  });
});
