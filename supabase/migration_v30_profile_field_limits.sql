-- =====================================================================
-- YOUR KITCHEN CO. (YKC) - MIGRATION V30
-- Run in DataGrip as postgres, whole file selected, after v29. Safe to re-run.
-- Run section 1 of supabase/audit/v30_profile_field_tests.sql first;
-- afterwards run the whole test file.
--
-- Customers can now edit their own name and phone number in Profile.
-- The app checks both, but anyone holding their own sign-in token can
-- call the database directly and skip the app. These rules make the
-- database refuse what the app refuses:
--   full_name     at most 120 characters, no control characters
--   phone_number  empty, or 9 to 15 digits written with digits, spaces,
--                 + ( ) . - only, at most 30 characters
-- NULL stays allowed for both: a new account has neither until the
-- details step. Existing rows are not checked (NOT VALID), so the
-- migration cannot fail on old data; every new write is checked.
-- src/utils/profileFields.ts holds the same rules for the app.
-- =====================================================================

BEGIN;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_full_name_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_full_name_check CHECK (
    full_name IS NULL
    OR (char_length(full_name) <= 120 AND full_name !~ '[[:cntrl:]]')
  ) NOT VALID;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_phone_number_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_phone_number_check CHECK (
    phone_number IS NULL
    OR phone_number = ''
    OR (
      phone_number ~ '^[0-9+ ().-]{1,30}$'
      AND char_length(regexp_replace(phone_number, '[^0-9]', '', 'g')) BETWEEN 9 AND 15
    )
  ) NOT VALID;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v30_profile_field_limits',
        'Database limits on the name and phone number customers can now edit themselves')
ON CONFLICT (version) DO NOTHING;

COMMIT;
