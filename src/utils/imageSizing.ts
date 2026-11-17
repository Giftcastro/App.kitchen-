/**
 * Asks the image host for a picture no larger than the screen needs.
 *
 * Category images were requested 1200 px wide for a banner about 360 px wide, so each one was
 * several times heavier than necessary. Widths are rounded to a few fixed sizes so every screen
 * asks for the same address and shares one cached copy.
 */

export const IMAGE_WIDTHS = {
  /** Small squares in order lists and the admin section list. */
  thumb: 200,
  /** Category banners and the dish sheet, sharp on high-density phone screens. */
  banner: 800,
} as const;

export type ImageWidthPreset = keyof typeof IMAGE_WIDTHS;

const RESIZABLE_HOSTS = ['images.unsplash.com'];

/** The same image at the preset width, when the host can resize it; otherwise unchanged. */
export function sizedImageUrl(url: string | undefined | null, preset: ImageWidthPreset): string {
  const raw = (url || '').trim();
  if (!raw) return '';

  const match = /^https:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(raw);
  if (!match || !RESIZABLE_HOSTS.includes(match[1].toLowerCase())) return raw;

  const [, host, path, query = ''] = match;
  const params = new Map<string, string>();
  for (const pair of query.replace(/^\?/, '').split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    params.set(eq === -1 ? pair : pair.slice(0, eq), eq === -1 ? '' : pair.slice(eq + 1));
  }
  // A fixed height or device ratio would fight the width, so they are removed.
  params.delete('h');
  params.delete('dpr');
  params.set('w', String(IMAGE_WIDTHS[preset]));
  params.set('q', preset === 'thumb' ? '60' : '70');
  params.set('auto', 'format');
  params.set('fit', 'crop');

  const ordered = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  return `https://${host}${path}?${ordered.map(([k, v]) => (v === '' ? k : `${k}=${v}`)).join('&')}`;
}
