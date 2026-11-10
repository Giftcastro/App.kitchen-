-- YKC V14: staff invitations. An admin invites one email address as Kitchen
-- Staff or Admin. The invitation is a single-use link that expires after
-- 5 minutes, works only for that email after its 8-digit code is confirmed,
-- and only for a brand-new account. Customers still join any company freely.
-- Safe to run more than once. Run the whole file at once.

BEGIN;

-- 1. Invitations. Only a SHA-256 fingerprint of each link is stored, so even
--    someone who reads this table cannot use an invitation.
CREATE TABLE IF NOT EXISTS public.staff_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL CHECK (email = LOWER(TRIM(email)) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.app_role NOT NULL CHECK (role IN ('chef', 'admin')),
  token_hash TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  wrong_account_attempts INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT staff_invites_five_minutes CHECK (expires_at > created_at AND expires_at <= created_at + INTERVAL '5 minutes')
);
CREATE INDEX IF NOT EXISTS idx_staff_invites_email ON public.staff_invites(email);

-- Every attempt to use an invitation, kept to slow down guessing.
CREATE TABLE IF NOT EXISTS public.staff_invite_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  succeeded BOOLEAN NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staff_invite_attempts_user ON public.staff_invite_attempts(user_id, attempted_at DESC);

ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invite_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_invites, public.staff_invite_attempts FROM anon, authenticated;
GRANT SELECT ON public.staff_invites TO authenticated;

-- Admins can see the list. Nobody can write to it except through the functions below.
DROP POLICY IF EXISTS "staff_invites_admin_read" ON public.staff_invites;
CREATE POLICY "staff_invites_admin_read" ON public.staff_invites
  FOR SELECT TO authenticated USING (public.current_user_is_admin());

-- 2. Admin creates an invitation. The link is returned once and never stored.
CREATE OR REPLACE FUNCTION public.create_staff_invite(p_email TEXT, p_role TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_email TEXT := LOWER(TRIM(COALESCE(p_email, '')));
  v_token TEXT;
  v_invite public.staff_invites%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can invite staff' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('chef', 'admin') THEN
    RAISE EXCEPTION 'Choose Kitchen Staff or Admin' USING ERRCODE = '22023';
  END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Enter a valid email address' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE LOWER(email) = v_email;
  IF FOUND AND v_profile.role IN ('chef', 'admin') THEN
    RAISE EXCEPTION 'This person is already staff. Change their role in Users instead' USING ERRCODE = '22023';
  END IF;
  IF FOUND AND (v_profile.company_id IS NOT NULL
                OR EXISTS (SELECT 1 FROM public.orders WHERE user_id = v_profile.id)) THEN
    RAISE EXCEPTION 'This email belongs to a registered customer. Change their role in Users instead' USING ERRCODE = '22023';
  END IF;

  -- One live invitation per person: older ones stop working.
  UPDATE public.staff_invites
  SET revoked_at = NOW(), revoked_by = auth.uid()
  WHERE email = v_email AND used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW();

  -- 192 random bits: cannot be guessed.
  v_token := 'ykcinv_' || encode(gen_random_bytes(24), 'hex');

  INSERT INTO public.staff_invites (email, role, token_hash, created_by, expires_at)
  VALUES (v_email, p_role::public.app_role, encode(digest(v_token, 'sha256'), 'hex'), auth.uid(), NOW() + INTERVAL '5 minutes')
  RETURNING * INTO v_invite;

  RETURN jsonb_build_object(
    'id', v_invite.id,
    'token', v_token,
    'email', v_invite.email,
    'role', v_invite.role,
    'expiresAt', v_invite.expires_at
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_staff_invite(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_staff_invite(TEXT, TEXT) TO authenticated;

-- 3. Admin cancels an invitation that has not been used.
CREATE OR REPLACE FUNCTION public.revoke_staff_invite(p_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can cancel invitations' USING ERRCODE = '42501';
  END IF;
  UPDATE public.staff_invites
  SET revoked_at = NOW(), revoked_by = auth.uid()
  WHERE id = p_id AND used_at IS NULL AND revoked_at IS NULL;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_staff_invite(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_staff_invite(UUID) TO authenticated;

-- 4. The invited person, signed in with their confirmed email, accepts.
--    Every failure gives the same message, so the link cannot be probed.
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

  IF v_invite.id IS NULL
     OR v_invite.used_at IS NOT NULL
     OR v_invite.revoked_at IS NOT NULL
     OR v_invite.expires_at <= NOW()
     OR v_profile.id IS NULL
     OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid AND u.email_confirmed_at IS NOT NULL)
     OR LOWER(v_profile.email) <> v_invite.email
     OR v_profile.role <> 'user'
     OR v_profile.company_id IS NOT NULL
     OR EXISTS (SELECT 1 FROM public.orders WHERE user_id = v_uid) THEN
    -- Someone else's account trying a real link: after 3 tries the link is cancelled.
    IF v_invite.id IS NOT NULL AND v_profile.id IS NOT NULL AND LOWER(v_profile.email) <> v_invite.email THEN
      UPDATE public.staff_invites
      SET wrong_account_attempts = wrong_account_attempts + 1,
          revoked_at = CASE WHEN wrong_account_attempts + 1 >= 3 THEN NOW() ELSE revoked_at END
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

-- 5. The profile guard from v8, unchanged except for one case: a person may take
--    the role of an invitation for their own email that they used just now.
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
BEGIN
  -- Server contexts (no user JWT) and admins are the only ones exempt.
  IF auth.uid() IS NULL OR public.current_user_is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'user'::public.app_role;
    NEW.is_suspended := FALSE;
    v_old_company := NULL;
  ELSE
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      IF NOT (
        NEW.is_suspended IS NOT DISTINCT FROM OLD.is_suspended
        AND OLD.role = 'user'::public.app_role
        AND NEW.id = auth.uid()
        AND OLD.company_id IS NULL
        AND NEW.company_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.staff_invites i
          WHERE i.used_by = NEW.id
            AND i.role = NEW.role
            AND i.email = LOWER(NEW.email)
            AND i.used_at >= NOW() - INTERVAL '1 minute'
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

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v14_staff_invitations', 'Single-use 5-minute staff invitations bound to one email')
ON CONFLICT (version) DO NOTHING;

COMMIT;
