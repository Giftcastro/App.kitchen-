-- YKC V30 TESTS. Run in DataGrip as postgres.
-- Section 1 is read only: run it BEFORE the migration as a preflight, and again after.
-- Section 2 ends by raising an error on purpose, which rolls back all test data.
-- The error text IS the report: every line should say PASS.

-- 1a. Expect v30 listed (after the migration only).
SELECT version, applied_at FROM public.applied_migrations WHERE version = 'v30_profile_field_limits';

-- 1b. Existing names and phone numbers the new rules would refuse. Expect no rows.
--     Rows here do not block the migration, but the person cannot save their
--     profile until the value is fixed, so tidy them up.
SELECT id, email, char_length(full_name) AS name_length, phone_number
FROM public.profiles
WHERE (full_name IS NOT NULL AND (char_length(full_name) > 120 OR full_name ~ '[[:cntrl:]]'))
   OR (phone_number IS NOT NULL AND phone_number <> '' AND NOT (
         phone_number ~ '^[0-9+ ().-]{1,30}$'
         AND char_length(regexp_replace(phone_number, '[^0-9]', '', 'g')) BETWEEN 9 AND 15));

-- 2. What a signed-in customer can and cannot do to profiles, orders and holidays.
DO $$
DECLARE
  v_cust UUID; v_other UUID; v_order UUID; v_date DATE := CURRENT_DATE + 14;
  v_r TEXT := E'\n'; v_n INT; v_id TEXT := gen_random_uuid()::TEXT;
BEGIN
  WHILE EXTRACT(DOW FROM v_date) IN (0, 6)
     OR EXISTS (SELECT 1 FROM public.public_holidays WHERE holiday_date = v_date) LOOP
    v_date := v_date + 1;
  END LOOP;

  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'v30a-' || v_id || '@gmail.example', NOW()) RETURNING id INTO v_cust;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'v30b-' || v_id || '@gmail.example', NOW()) RETURNING id INTO v_other;
  UPDATE public.profiles SET full_name = 'Other Person', phone_number = '082 000 0000' WHERE id = v_other;

  BEGIN
    INSERT INTO public.orders (order_number, user_id, target_delivery_date)
    VALUES ('V30-' || v_id, v_other, v_date) RETURNING id INTO v_order;
  EXCEPTION WHEN OTHERS THEN
    v_r := v_r || 'SKIP order read test, could not create a test order: ' || SQLERRM || E'\n';
  END;

  -- Act as the first customer, the way the app's Edit Account sheet does.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);

  UPDATE public.profiles SET full_name = 'Thandi Mokoena', phone_number = '+27 (82) 123-4567' WHERE id = v_cust;
  SELECT count(*) INTO v_n FROM public.profiles
  WHERE id = v_cust AND full_name = 'Thandi Mokoena' AND phone_number = '+27 (82) 123-4567';
  v_r := v_r || CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END || E' customer can save a normal name and phone\n';

  UPDATE public.profiles SET phone_number = '' WHERE id = v_cust;
  v_r := v_r || E'PASS customer can clear their phone number\n';

  BEGIN
    UPDATE public.profiles SET full_name = repeat('A', 121) WHERE id = v_cust;
    v_r := v_r || E'FAIL saved a 121-character name\n';
  EXCEPTION WHEN check_violation THEN v_r := v_r || E'PASS a name over 120 characters is refused\n'; END;

  BEGIN
    UPDATE public.profiles SET full_name = 'Bad' || chr(10) || 'Name' WHERE id = v_cust;
    v_r := v_r || E'FAIL saved a name with a line break\n';
  EXCEPTION WHEN check_violation THEN v_r := v_r || E'PASS a name with control characters is refused\n'; END;

  BEGIN
    UPDATE public.profiles SET phone_number = '<script>alert(1)</script>' WHERE id = v_cust;
    v_r := v_r || E'FAIL saved markup as a phone number\n';
  EXCEPTION WHEN check_violation THEN v_r := v_r || E'PASS markup in the phone number is refused\n'; END;

  BEGIN
    UPDATE public.profiles SET phone_number = '0821234' WHERE id = v_cust;
    v_r := v_r || E'FAIL saved a 7-digit phone number\n';
  EXCEPTION WHEN check_violation THEN v_r := v_r || E'PASS a phone number with too few digits is refused\n'; END;

  BEGIN
    UPDATE public.profiles SET phone_number = repeat('1', 16) WHERE id = v_cust;
    v_r := v_r || E'FAIL saved a 16-digit phone number\n';
  EXCEPTION WHEN check_violation THEN v_r := v_r || E'PASS a phone number with too many digits is refused\n'; END;

  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_cust;
    v_r := v_r || E'FAIL customer made themselves an admin\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS customer cannot change their own role\n'; END;

  UPDATE public.profiles SET full_name = 'Hijacked' WHERE id = v_other;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_r := v_r || CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END || E' customer cannot rename another customer\n';

  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_other;
  v_r := v_r || CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END || E' customer cannot read another customer''s profile\n';

  IF v_order IS NOT NULL THEN
    SELECT count(*) INTO v_n FROM public.orders WHERE id = v_order;
    v_r := v_r || CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END
      || E' customer cannot read another customer''s order (Realtime uses the same rule)\n';
  END IF;

  SELECT count(*) INTO v_n FROM public.public_holidays;
  v_r := v_r || E'PASS customer can read public holidays\n';

  BEGIN
    INSERT INTO public.public_holidays (holiday_date, name) VALUES (v_date, 'Fake holiday');
    v_r := v_r || E'FAIL customer added a public holiday\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS customer cannot add a public holiday\n'; END;

  RAISE EXCEPTION 'V30 TEST REPORT (rolled back):%', v_r;
END$$;
