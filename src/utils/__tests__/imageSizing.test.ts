import { sizedImageUrl } from '../imageSizing';

const UNSPLASH = 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd';

describe('image sizing', () => {
  it('asks for a banner-sized picture instead of the 1200 px original', () => {
    expect(sizedImageUrl(`${UNSPLASH}?w=1200&auto=format&fit=crop&q=80`, 'banner')).toBe(
      `${UNSPLASH}?auto=format&fit=crop&q=70&w=800`
    );
  });

  it('asks for a small picture for thumbnails', () => {
    expect(sizedImageUrl(`${UNSPLASH}?w=1200&q=80`, 'thumb')).toBe(`${UNSPLASH}?auto=format&fit=crop&q=60&w=200`);
  });

  it('gives the same address however the link was written, so one cached copy is shared', () => {
    const a = sizedImageUrl(`${UNSPLASH}?w=1200&auto=format&fit=crop&q=80`, 'banner');
    const b = sizedImageUrl(`${UNSPLASH}?q=80&fit=crop&w=600&auto=format`, 'banner');
    const c = sizedImageUrl(UNSPLASH, 'banner');
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it('removes a fixed height or device ratio and keeps other settings', () => {
    expect(sizedImageUrl(`${UNSPLASH}?h=900&dpr=3&crop=faces&w=2000`, 'banner')).toBe(
      `${UNSPLASH}?auto=format&crop=faces&fit=crop&q=70&w=800`
    );
  });

  it('leaves links from other hosts exactly as they are', () => {
    for (const url of [
      'https://cdn.example.co.za/menu/ciao-italy.jpg?v=3',
      'https://project.supabase.co/storage/v1/object/sign/avatars/u/a.jpg?token=abc',
      'https://evil.example/images.unsplash.com/x.jpg?w=1',
    ]) {
      expect(sizedImageUrl(url, 'banner')).toBe(url);
    }
  });

  it('returns nothing for an empty link', () => {
    expect(sizedImageUrl(undefined, 'banner')).toBe('');
    expect(sizedImageUrl('   ', 'thumb')).toBe('');
  });
});
