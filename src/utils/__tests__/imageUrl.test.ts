import { imageUrlProblem, isValidImageUrl } from '../imageUrl';

describe('category image links', () => {
  it('accepts a normal secure image link', () => {
    expect(isValidImageUrl('https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=80')).toBe(true);
    expect(isValidImageUrl('  https://cdn.example.co.za/menu/ciao-italy.jpg  ')).toBe(true);
    expect(isValidImageUrl('https://example.com:8443/a.png')).toBe(true);
  });

  it('refuses anything that is not https', () => {
    expect(imageUrlProblem('http://example.com/a.jpg')).toMatch(/https/);
    for (const bad of ['javascript:alert(1)', 'data:image/png;base64,AAAA', 'file:///etc/passwd', 'ftp://example.com/a.jpg', '//example.com/a.jpg']) {
      expect(isValidImageUrl(bad)).toBe(false);
    }
  });

  it('refuses links that try to break out of the image', () => {
    for (const bad of [
      'https://example.com/a.jpg" onerror="alert(1)',
      "https://example.com/a.jpg'><script>",
      'https://example.com/a b.jpg',
      'https://user:pass@example.com/a.jpg',
      'https://localhost/a.jpg',
      'https://',
      'https://.com/a.jpg',
    ]) {
      expect(isValidImageUrl(bad)).toBe(false);
    }
  });

  it('refuses an empty or oversized link', () => {
    expect(isValidImageUrl('   ')).toBe(false);
    expect(isValidImageUrl(`https://example.com/${'a'.repeat(2100)}`)).toBe(false);
  });
});
