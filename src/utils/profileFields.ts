// Mirrors the profiles_full_name_check and profiles_phone_number_check constraints in
// supabase/migration_v30_profile_field_limits.sql, so the app rejects what the database would.

export const FULL_NAME_MAX_LENGTH = 120;

const PHONE_ALLOWED = /^[0-9+ ().-]{1,30}$/;

export function isValidFullName(value: string): boolean {
  const name = value.trim();
  return name.length >= 3 && name.length <= FULL_NAME_MAX_LENGTH && !/[\u0000-\u001f\u007f]/.test(name);
}

export function isValidPhoneNumber(value: string): boolean {
  const phone = value.trim();
  const digits = phone.replace(/\D/g, '').length;
  return PHONE_ALLOWED.test(phone) && digits >= 9 && digits <= 15;
}
