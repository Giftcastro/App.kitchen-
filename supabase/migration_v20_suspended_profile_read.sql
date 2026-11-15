-- YKC V20: a suspended account reads only its own profile. Requires v7 and v19.
-- Run supabase/audit/v19_onboarding_tests.sql afterwards; every line should say PASS.
-- Safe to run more than once. Run the whole file at once.
--
-- Why: after v19 on production, checks A19 and A21 still failed. A suspended admin or
-- kitchen staff member could still read every profile, because production has a read
-- rule on profiles that does not go through the role helpers v19 rebuilt.
-- A restrictive rule combines with AND, so it holds whatever other read rules exist.

BEGIN;

DROP POLICY IF EXISTS "suspended_read_own_only" ON public.profiles;
CREATE POLICY "suspended_read_own_only" ON public.profiles
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (id = auth.uid() OR (SELECT public.current_user_is_active()));

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v20_suspended_profile_read', 'Suspended accounts read only their own profile')
ON CONFLICT (version) DO NOTHING;

COMMIT;
