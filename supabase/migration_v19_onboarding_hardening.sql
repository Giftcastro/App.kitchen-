-- YKC V19: onboarding hardening. Requires v6 to v14.
-- Run supabase/audit/v19_onboarding_tests.sql afterwards; every line should say PASS.
-- Safe to run more than once. Run the whole file at once.
--
-- Closes:
--   1. A suspended admin or kitchen staff member kept every staff power
--   2. A profile row could be created carrying someone else's email
--   3. A staff invitation was matched against the profile's email, not the confirmed sign-in email
--   4. A used invitation could be replayed for a minute to take a removed role back
--   5. An admin could remove their own admin role or suspend themselves
--   6. Role and suspension changes left no record of who made them

BEGIN;

-- 1. Staff powers stop the moment an account is suspended. Roles are read from
--    the database on every request, never from the sign-in token.
CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'::public.app_role AND NOT is_suspended
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_staff()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin'::public.app_role, 'chef'::public.app_role) AND NOT is_suspended
  );
$$;

-- The older helpers are still used by several policies. Their parameter names differ
-- between databases, so each is rebuilt with whatever name it already has.
DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN
    SELECT p.proname, COALESCE(p.proargnames[1], '_user_id') AS arg1, COALESCE(p.proargnames[2], '_role') AS arg2, p.pronargs
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND ((p.proname IN ('is_admin', 'is_chef') AND p.pronargs = 1 AND p.proargtypes[0] = 'uuid'::regtype)
        OR (p.proname = 'has_role' AND p.pronargs = 2 AND p.proargtypes[0] = 'uuid'::regtype
            AND p.proargtypes[1] = 'public.app_role'::regtype))
  LOOP
    IF f.proname = 'has_role' THEN
      EXECUTE format($f$
        CREATE OR REPLACE FUNCTION public.has_role(%I UUID, %I public.app_role)
        RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
        AS $b$ SELECT EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = $1 AND (role = $2 OR role = 'admin'::public.app_role) AND NOT is_suspended
        ) $b$ $f$, f.arg1, f.arg2);
    ELSE
      EXECUTE format($f$
        CREATE OR REPLACE FUNCTION public.%I(%I UUID)
        RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
        AS $b$ SELECT EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = $1 AND role = %L::public.app_role AND NOT is_suspended
        ) $b$ $f$, f.proname, f.arg1, CASE f.proname WHEN 'is_admin' THEN 'admin' ELSE 'chef' END);
    END IF;
  END LOOP;
END$$;

-- 2. A record of every role and suspension change: who, to whom, and how.
--    It holds account ids only, so it stays valid after a customer is deleted.
CREATE TABLE IF NOT EXISTS public.account_access_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target_user UUID NOT NULL,
  actor UUID,
  old_role public.app_role,
  new_role public.app_role,
  old_suspended BOOLEAN,
  new_suspended BOOLEAN,
  via TEXT NOT NULL CHECK (via IN ('admin', 'invite', 'server')),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_account_access_log_target ON public.account_access_log(target_user, changed_at DESC);

ALTER TABLE public.account_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_access_log FROM anon, authenticated;
GRANT SELECT ON public.account_access_log TO authenticated;

DROP POLICY IF EXISTS "account_access_log_admin_read" ON public.account_access_log;
CREATE POLICY "account_access_log_admin_read" ON public.account_access_log
  FOR SELECT TO authenticated USING (public.current_user_is_admin());

CREATE OR REPLACE FUNCTION public.log_account_access_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
    INSERT INTO public.account_access_log (target_user, actor, old_role, new_role, old_suspended, new_suspended, via)
    VALUES (
      NEW.id, auth.uid(), OLD.role, NEW.role, OLD.is_suspended, NEW.is_suspended,
      CASE WHEN auth.uid() IS NULL THEN 'server' WHEN auth.uid() = NEW.id THEN 'invite' ELSE 'admin' END
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_account_access_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_log_account_access_change ON public.profiles;
CREATE TRIGGER trg_log_account_access_change
  AFTER UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.log_account_access_change();

-- 3. The profile guard. Same rules as v14, plus:
--    - a new profile always carries the account's own confirmed sign-in email
--    - an admin cannot change their own role or suspension (so the last admin cannot lock everyone out)
--    - an invitation gives its role only inside the request that used it
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_old_company UUID;
  v_location public.delivery_locations%ROWTYPE;
  v_binding BOOLEAN;
  v_location_changed BOOLEAN;
  v_auth_email TEXT;
BEGIN
  -- Server contexts (no user JWT) are exempt.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.current_user_is_admin() THEN
    IF TG_OP = 'UPDATE' AND NEW.id = auth.uid()
       AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended) THEN
      RAISE EXCEPTION 'You cannot change your own role or suspension. Ask another administrator.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT LOWER(u.email) INTO v_auth_email
    FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL;

    IF NEW.id IS DISTINCT FROM auth.uid() OR v_auth_email IS NULL THEN
      RAISE EXCEPTION 'Confirm your email address before creating a profile' USING ERRCODE = '42501';
    END IF;

    NEW.email := v_auth_email;
    NEW.role := 'user'::public.app_role;
    NEW.is_suspended := FALSE;
    v_old_company := NULL;
  ELSE
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      IF NOT (
        NEW.is_suspended IS NOT DISTINCT FROM OLD.is_suspended
        AND NOT OLD.is_suspended
        AND OLD.role = 'user'::public.app_role
        AND NEW.id = auth.uid()
        AND OLD.company_id IS NULL
        AND NEW.company_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.staff_invites i
          WHERE i.used_by = NEW.id
            AND i.role = NEW.role
            AND i.email = LOWER(NEW.email)
            -- NOW() is fixed for a whole request, so this is true only inside the
            -- request that accepted the invitation. It can never be replayed later.
            AND i.used_at = NOW()
            AND i.revoked_at IS NULL
        )
      ) THEN
        RAISE EXCEPTION 'Only an administrator can change role or suspension status'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR LOWER(NEW.email) IS DISTINCT FROM LOWER(OLD.email) THEN
      RAISE EXCEPTION 'Account identity cannot be changed here' USING ERRCODE = '42501';
    END IF;
    v_old_company := OLD.company_id;
  END IF;

  -- Set once at registration. After that only an administrator can move a customer.
  IF v_old_company IS NOT NULL AND NEW.company_id IS DISTINCT FROM v_old_company THEN
    RAISE EXCEPTION 'Your company cannot be changed after registration' USING ERRCODE = '42501';
  END IF;

  v_binding := v_old_company IS NULL AND NEW.company_id IS NOT NULL;

  IF v_binding AND NOT EXISTS (
    SELECT 1 FROM public.companies WHERE id = NEW.company_id AND is_active
  ) THEN
    RAISE EXCEPTION 'That company is not available' USING ERRCODE = '42501';
  END IF;

  IF NEW.company_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_location_changed := v_binding OR NEW.location_name IS DISTINCT FROM OLD.location_name;

  IF v_location_changed THEN
    SELECT * INTO v_location FROM public.delivery_locations
    WHERE id = public.company_location_id(NEW.company_id, NEW.location_name);

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Choose one of your company''s delivery sites' USING ERRCODE = '42501';
    END IF;

    -- These come from the company's record, never from the client.
    NEW.delivery_location_id := v_location.id;
    NEW.building_name := v_location.building_name;

    IF NOT public.is_valid_company_dropoff(NEW.company_id, NEW.delivery_floor) THEN
      SELECT f.floor_label INTO NEW.delivery_floor
      FROM public.dropoff_floors f
      WHERE f.location_id = v_location.id
      ORDER BY f.is_default DESC, f.created_at
      LIMIT 1;
      NEW.delivery_floor := COALESCE(NEW.delivery_floor, NEW.location_name);
    END IF;
  ELSE
    NEW.delivery_location_id := OLD.delivery_location_id;
    NEW.building_name := OLD.building_name;

    IF NEW.delivery_floor IS DISTINCT FROM OLD.delivery_floor
       AND NOT public.is_valid_company_dropoff(NEW.company_id, NEW.delivery_floor) THEN
      RAISE EXCEPTION 'Choose one of your company''s delivery points' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Accepting an invitation. The email that must match is the confirmed sign-in
--    email held by the auth server, and the profile must agree with it.
CREATE OR REPLACE FUNCTION public.redeem_staff_invite(p_token TEXT, p_full_name TEXT, p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_invite public.staff_invites%ROWTYPE;
  v_auth_email TEXT;
  v_name TEXT := NULLIF(LEFT(TRIM(COALESCE(p_full_name, '')), 120), '');
  v_phone TEXT := NULLIF(LEFT(TRIM(COALESCE(p_phone, '')), 30), '');
  c_invalid CONSTANT TEXT := 'This invitation is not valid. It may have expired, been used, or be for another email. Ask an admin for a new one.';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in with the invited email first' USING ERRCODE = '42501';
  END IF;

  -- At most 5 tries in 15 minutes per account.
  IF (SELECT COUNT(*) FROM public.staff_invite_attempts
      WHERE user_id = v_uid AND NOT succeeded AND attempted_at > NOW() - INTERVAL '15 minutes') >= 5 THEN
    RAISE EXCEPTION 'Too many attempts. Wait 15 minutes and ask an admin for a new invitation.' USING ERRCODE = '42501';
  END IF;

  IF v_name IS NULL OR v_phone IS NULL OR LENGTH(REGEXP_REPLACE(v_phone, '\D', '', 'g')) NOT BETWEEN 9 AND 15 THEN
    RAISE EXCEPTION 'Enter your full name and a valid phone number' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_invite FROM public.staff_invites
  WHERE token_hash = encode(digest(COALESCE(p_token, ''), 'sha256'), 'hex')
  FOR UPDATE;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;

  SELECT LOWER(u.email) INTO v_auth_email
  FROM auth.users u WHERE u.id = v_uid AND u.email_confirmed_at IS NOT NULL;

  IF v_invite.id IS NULL
     OR v_invite.used_at IS NOT NULL
     OR v_invite.revoked_at IS NOT NULL
     OR v_invite.expires_at <= NOW()
     OR v_profile.id IS NULL
     OR v_auth_email IS NULL
     OR v_auth_email IS DISTINCT FROM v_invite.email
     OR LOWER(v_profile.email) IS DISTINCT FROM v_invite.email
     OR v_profile.role IS DISTINCT FROM 'user'::public.app_role
     OR v_profile.is_suspended
     OR v_profile.company_id IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.orders WHERE user_id = v_uid) THEN
    -- Someone else's account trying a real link: after 3 tries the link is cancelled.
    IF v_invite.id IS NOT NULL AND v_auth_email IS DISTINCT FROM v_invite.email THEN
      UPDATE public.staff_invites
      SET wrong_account_attempts = wrong_account_attempts + 1,
          revoked_at = CASE WHEN wrong_account_attempts + 1 >= 3 THEN COALESCE(revoked_at, NOW()) ELSE revoked_at END
      WHERE id = v_invite.id;
    END IF;
    INSERT INTO public.staff_invite_attempts (user_id, succeeded) VALUES (v_uid, FALSE);
    -- Return, not raise, so the attempt and the counter above are kept.
    RETURN 'invalid: ' || c_invalid;
  END IF;

  UPDATE public.staff_invites SET used_at = NOW(), used_by = v_uid WHERE id = v_invite.id;

  -- The profile guard allows this role change only because of the invitation just used.
  UPDATE public.profiles
  SET role = v_invite.role, full_name = v_name, phone_number = v_phone, updated_at = NOW()
  WHERE id = v_uid;

  INSERT INTO public.staff_invite_attempts (user_id, succeeded) VALUES (v_uid, TRUE);
  RETURN v_invite.role::TEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.redeem_staff_invite(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_staff_invite(TEXT, TEXT, TEXT) TO authenticated;

-- 5. The sign-up company list is for an active account that has not joined a company yet.
CREATE OR REPLACE FUNCTION public.signup_company_directory()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.current_user_company_id() IS NOT NULL
     OR NOT public.current_user_is_active() THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'slug', c.slug, 'street_address', c.street_address, 'is_active', c.is_active,
      'delivery_locations', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', l.id, 'location_name', l.location_name, 'building_name', l.building_name,
          'street_address', l.street_address,
          'dropoff_floors', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('floor_label', f.floor_label))
            FROM public.dropoff_floors f WHERE f.location_id = l.id
          ), '[]'::jsonb)
        ))
        FROM public.delivery_locations l WHERE l.company_id = c.id
      ), '[]'::jsonb)
    ) ORDER BY c.name)
    FROM public.companies c WHERE c.is_active
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.signup_company_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.signup_company_directory() TO authenticated;

-- 6. Customers have no reason to delete rows from profiles; deletion goes through anonymise_customer.
REVOKE DELETE ON public.profiles FROM authenticated;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v19_onboarding_hardening', 'Suspended staff lose powers, invitation tied to confirmed email, no replay, access log')
ON CONFLICT (version) DO NOTHING;

COMMIT;
