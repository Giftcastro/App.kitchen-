// Profile photos. A customer's own upload is kept in the private "avatars" storage bucket at
// <user id>/<random>.jpg and shown through a short-lived signed link. Google sign-ins use the
// photo Google provides until the customer uploads one. Apple sign-in provides no photo.
//
// profiles.avatar_url holds one of:
//   null                 nothing chosen yet: use the Google photo if there is one, else initials
//   '<user id>/x.jpg'    an uploaded photo in the avatars bucket
//   'https://…googleusercontent.com/…'  the Google photo
//   'none'               the customer removed their photo: initials, even for Google accounts
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase, isSupabaseConfigured } from '../config/supabase';

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_REMOVED = 'none';
const AVATAR_PIXELS = 512;
const AVATAR_JPEG_QUALITY = 0.7;
const SIGNED_LINK_SECONDS = 60 * 60 * 24;

const GOOGLE_PHOTO = /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\/\S+$/i;

export const isGooglePhoto = (value?: string | null): value is string => !!value && GOOGLE_PHOTO.test(value);
export const isStoredAvatar = (value?: string | null): value is string =>
  !!value && value !== AVATAR_REMOVED && !/^https?:\/\//i.test(value);

/** Google photo links end in a size such as "=s96-c"; ask for 256 px so it stays sharp. */
export function sizedGooglePhoto(url: string): string {
  return /=s\d+(-c)?$/.test(url) ? url.replace(/=s\d+(-c)?$/, '=s256-c') : `${url}=s256-c`;
}

/** The Google photo from a Supabase sign-in, if the account signed in with Google. */
export function googlePhotoFromSession(sbUser: any): string | undefined {
  const raw = sbUser?.user_metadata?.avatar_url || sbUser?.user_metadata?.picture;
  return isGooglePhoto(raw) ? raw : undefined;
}

/** What the profile should show: the saved choice, else the Google photo, else nothing. */
export function chooseAvatar(saved: string | null | undefined, sbUser: any): string | undefined {
  if (saved === AVATAR_REMOVED) return undefined;
  if (isStoredAvatar(saved) || isGooglePhoto(saved)) return saved;
  return googlePhotoFromSession(sbUser);
}

/** Up to two initials for the fallback circle. */
export function initialsFor(name?: string, email?: string): string {
  const source = (name || '').trim() || (email || '').split('@')[0].replace(/[._-]+/g, ' ');
  const parts = source.split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || '?').slice(0, 2);
  return letters.toUpperCase();
}

/** A link the Image component can load, or undefined when there is no photo. */
export async function resolveAvatarUri(avatar?: string): Promise<string | undefined> {
  if (!avatar || avatar === AVATAR_REMOVED) return undefined;
  if (isGooglePhoto(avatar)) return sizedGooglePhoto(avatar);
  if (!isStoredAvatar(avatar) || !isSupabaseConfigured()) return undefined;
  const { data, error } = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(avatar, SIGNED_LINK_SECONDS);
  return error ? undefined : data?.signedUrl;
}

export type AvatarUploadResult =
  | { status: 'saved'; avatarUrl: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

/**
 * Lets the customer pick a photo, squares and shrinks it to 512 px JPEG (usually 30-80 KB),
 * uploads it, saves it on the profile and deletes the photo it replaces.
 */
export async function pickAndUploadAvatar(userId: string, previous?: string): Promise<AvatarUploadResult> {
  if (!isSupabaseConfigured() || !userId) return { status: 'error', message: 'Photos cannot be saved right now.' };

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (picked.canceled || !picked.assets?.[0]) return { status: 'cancelled' };

  try {
    const asset = picked.assets[0];
    let context = ImageManipulator.manipulate(asset.uri);
    const side = Math.min(asset.width || 0, asset.height || 0);
    if (side > 0 && asset.width !== asset.height) {
      context = context.crop({
        originX: Math.floor((asset.width - side) / 2),
        originY: Math.floor((asset.height - side) / 2),
        width: side,
        height: side,
      });
    }
    if (!side || side > AVATAR_PIXELS) context = context.resize({ width: AVATAR_PIXELS, height: AVATAR_PIXELS });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: AVATAR_JPEG_QUALITY, format: SaveFormat.JPEG });

    const body = await (await fetch(saved.uri)).arrayBuffer();
    const path = `${userId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.jpg`;

    const upload = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, body, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (upload.error) return { status: 'error', message: 'Your photo could not be uploaded. Please try again.' };

    const { error } = await supabase.from('profiles').update({ avatar_url: path }).eq('id', userId);
    if (error) {
      await supabase.storage.from(AVATAR_BUCKET).remove([path]);
      return { status: 'error', message: 'Your photo could not be saved. Please try again.' };
    }

    if (isStoredAvatar(previous) && previous !== path) {
      await supabase.storage.from(AVATAR_BUCKET).remove([previous]);
    }
    return { status: 'saved', avatarUrl: path };
  } catch {
    return { status: 'error', message: 'That photo could not be used. Please choose another.' };
  }
}

/** Removes the customer's photo. Google accounts then show initials too, not the Google photo. */
export async function removeAvatar(userId: string, previous?: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !userId) return false;
  const { error } = await supabase.from('profiles').update({ avatar_url: AVATAR_REMOVED }).eq('id', userId);
  if (error) return false;
  if (isStoredAvatar(previous)) await supabase.storage.from(AVATAR_BUCKET).remove([previous]);
  return true;
}

/** Deletes every stored photo of one person. Used by admins when a customer is deleted. */
export async function deleteAllAvatarsFor(userId: string): Promise<void> {
  if (!isSupabaseConfigured() || !userId) return;
  const { data } = await supabase.storage.from(AVATAR_BUCKET).list(userId, { limit: 100 });
  const paths = (data || []).map((f) => `${userId}/${f.name}`);
  if (paths.length > 0) await supabase.storage.from(AVATAR_BUCKET).remove(paths);
}
