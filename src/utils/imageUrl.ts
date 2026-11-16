/**
 * Category images are stored as a link (menu_categories.hero_image_url) and shown to every
 * customer, so only a plain secure web link is accepted: no javascript:, data: or file: links,
 * no embedded credentials, nothing absurdly long.
 */

export const MAX_IMAGE_URL_LENGTH = 2000;

/** Returns why a link cannot be used as a category image, or null if it can. */
export function imageUrlProblem(raw: string): string | null {
  const url = raw.trim();
  if (!url) return 'Paste a link to an image.';
  if (url.length > MAX_IMAGE_URL_LENGTH) return 'That link is too long.';
  if (/\s/.test(url) || /[<>"'`\\]/.test(url)) return 'That link contains characters a web link cannot have.';
  if (!/^https:\/\//i.test(url)) return 'The link must start with https://';

  const match = /^https:\/\/([^/?#]+)/i.exec(url);
  const host = match ? match[1] : '';
  if (!host || host.includes('@')) return 'That is not a valid web link.';
  const hostname = host.replace(/:\d+$/, '');
  if (!/^[a-z0-9.-]+$/i.test(hostname) || !hostname.includes('.') || /^\.|\.$|\.\./.test(hostname)) {
    return 'That is not a valid web link.';
  }
  return null;
}

export const isValidImageUrl = (raw: string): boolean => imageUrlProblem(raw) === null;
