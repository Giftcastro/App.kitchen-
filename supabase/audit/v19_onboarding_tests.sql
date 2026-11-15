-- YKC V19 ONBOARDING ATTACK TESTS. Run after migration_v19_onboarding_hardening.sql.
-- Ends by raising an error on purpose, which rolls back all test data.
-- The error text IS the report: every line should say PASS.

DO $$
DECLARE
  v_me TEXT := current_user;
  v_id TEXT := REPLACE(gen_random_uuid()::TEXT, '-', '');
  v_r TEXT := E'\n';
  v_n INT; v_t TEXT; v_j JSONB; v_tok TEXT; v_tok2 TEXT; v_inv UUID;
  v_co UUID; v_co_off UUID;
  v_admin UUID; v_admin2 UUID; v_susp_admin UUID; v_chef UUID; v_susp_chef UUID; v_cust UUID;
  v_new UUID; v_new2 UUID; v_other UUID; v_other2 UUID; v_unconf UUID; v_spoof UUID; v_guess UUID; v_replay UUID;
  v_binder UUID; v_susp_new UUID; v_victim UUID;
BEGIN
  -- ---------- Fixtures (set up as the database owner, with no signed-in user) ----------
  INSERT INTO public.companies (name, street_address) VALUES ('Onboard test ' || v_id, '1 Test St') RETURNING id INTO v_co;
  INSERT INTO public.companies (name, street_address, is_active) VALUES ('Onboard closed ' || v_id, '2 Test St', FALSE) RETURNING id INTO v_co_off;
  INSERT INTO public.delivery_locations (company_id, location_name, building_name, street_address) VALUES (v_co, 'HQ', 'Tower A', '1 Test St');
  INSERT INTO public.delivery_locations (company_id, location_name, building_name, street_address) VALUES (v_co_off, 'Closed HQ', 'Tower Z', '2 Test St');

  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'admin-' || v_id || '@t.example', NOW()) RETURNING id INTO v_admin;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'admin2-' || v_id || '@t.example', NOW()) RETURNING id INTO v_admin2;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'suspadmin-' || v_id || '@t.example', NOW()) RETURNING id INTO v_susp_admin;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'chef-' || v_id || '@t.example', NOW()) RETURNING id INTO v_chef;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'suspchef-' || v_id || '@t.example', NOW()) RETURNING id INTO v_susp_chef;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'cust-' || v_id || '@t.example', NOW()) RETURNING id INTO v_cust;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'new-' || v_id || '@t.example', NOW()) RETURNING id INTO v_new;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'new2-' || v_id || '@t.example', NOW()) RETURNING id INTO v_new2;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'other-' || v_id || '@t.example', NOW()) RETURNING id INTO v_other;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'other2-' || v_id || '@t.example', NOW()) RETURNING id INTO v_other2;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'spoof-' || v_id || '@t.example', NOW()) RETURNING id INTO v_spoof;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'guess-' || v_id || '@t.example', NOW()) RETURNING id INTO v_guess;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'replay-' || v_id || '@t.example', NOW()) RETURNING id INTO v_replay;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'binder-' || v_id || '@t.example', NOW()) RETURNING id INTO v_binder;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'suspnew-' || v_id || '@t.example', NOW()) RETURNING id INTO v_susp_new;
  INSERT INTO auth.users (id, email, email_confirmed_at) VALUES (gen_random_uuid(), 'victim2-' || v_id || '@t.example', NOW()) RETURNING id INTO v_victim;
  INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), 'unconf-' || v_id || '@t.example') RETURNING id INTO v_unconf;

  UPDATE public.profiles SET role = 'admin' WHERE id IN (v_admin, v_admin2);
  UPDATE public.profiles SET role = 'admin', is_suspended = TRUE WHERE id = v_susp_admin;
  UPDATE public.profiles SET role = 'chef' WHERE id = v_chef;
  UPDATE public.profiles SET role = 'chef', is_suspended = TRUE WHERE id = v_susp_chef;
  UPDATE public.profiles SET company_id = v_co, location_name = 'HQ' WHERE id = v_cust;
  UPDATE public.profiles SET is_suspended = TRUE WHERE id = v_susp_new;
  -- An account whose profile row is missing (the sign-up trigger failed, or the row was removed).
  DELETE FROM public.profiles WHERE id = v_spoof;

  -- =====================================================================
  -- A. ROLES: nobody gives themselves, or anyone else, a role they should not have
  -- =====================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_cust;
    v_r := v_r || E'FAIL A1 customer made themselves admin\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A1 customer cannot make themselves admin\n'; END;
  BEGIN
    UPDATE public.profiles SET role = 'chef' WHERE id = v_cust;
    v_r := v_r || E'FAIL A2 customer made themselves kitchen staff\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A2 customer cannot make themselves kitchen staff\n'; END;
  BEGIN
    UPDATE public.profiles SET is_suspended = TRUE WHERE id = v_other;
    UPDATE public.profiles SET role = 'admin' WHERE id = v_other;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_other AND (role <> 'user' OR is_suspended);
  v_r := v_r || format(E'%s A3 customer cannot change another account (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);

  PERFORM set_config('role', 'authenticated', true);
  SELECT count(*) INTO v_n FROM public.profiles;
  v_r := v_r || format(E'%s A4 customer sees only their own profile (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);
  BEGIN
    SELECT count(*) INTO v_n FROM public.staff_invites;
    v_r := v_r || format(E'%s A5 customer sees no invitations (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A5 customer sees no invitations\n'; END;
  BEGIN
    DELETE FROM public.profiles WHERE id = v_cust;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_r := v_r || format(E'%s A6 customer cannot delete their profile row (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A6 customer cannot delete their profile row\n'; END;
  BEGIN
    UPDATE public.profiles SET email = 'admin-' || v_id || '@t.example' WHERE id = v_cust;
    v_r := v_r || E'FAIL A7 customer changed the email on their profile\n';
  EXCEPTION WHEN insufficient_privilege OR unique_violation THEN v_r := v_r || E'PASS A7 customer cannot change the email on their profile\n'; END;
  PERFORM set_config('role', v_me, true);

  -- Kitchen staff
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_chef, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_chef;
    v_r := v_r || E'FAIL A8 kitchen staff made themselves admin\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A8 kitchen staff cannot make themselves admin\n'; END;
  BEGIN
    UPDATE public.profiles SET role = 'chef' WHERE id = v_other;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.create_staff_invite('x-' || v_id || '@t.example', 'admin');
    v_r := v_r || E'FAIL A9 kitchen staff created an invitation\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A9 kitchen staff cannot create an invitation\n'; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_other AND role <> 'user';
  v_r := v_r || format(E'%s A10 kitchen staff cannot change another account''s role (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- Admin
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  UPDATE public.profiles SET role = 'chef' WHERE id = v_other2;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_other2 AND role = 'chef';
  v_r := v_r || format(E'%s A11 admin can change a role from the Users screen (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);
  SELECT count(*) INTO v_n FROM public.account_access_log WHERE target_user = v_other2 AND actor = v_admin AND new_role = 'chef';
  v_r := v_r || format(E'%s A12 the role change is recorded with who made it (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);

  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    UPDATE public.profiles SET role = 'user' WHERE id = v_admin;
    v_r := v_r || E'FAIL A13 admin removed their own admin role\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A13 admin cannot remove their own admin role\n'; END;
  BEGIN
    UPDATE public.profiles SET is_suspended = TRUE WHERE id = v_admin;
    v_r := v_r || E'FAIL A14 admin suspended themselves\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A14 admin cannot suspend themselves\n'; END;
  BEGIN
    INSERT INTO public.staff_invites (email, role, token_hash, expires_at) VALUES ('forged-' || v_id || '@t.example', 'admin', 'x', NOW() + INTERVAL '1 minute');
    v_r := v_r || E'FAIL A15 invitation row written directly\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A15 invitations cannot be written directly, even by an admin\n'; END;
  BEGIN
    INSERT INTO public.account_access_log (target_user, actor, new_role) VALUES (v_other, v_other, 'admin');
    v_r := v_r || E'FAIL A16 access log written directly\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A16 the access log cannot be written or edited by anyone signed in\n'; END;
  PERFORM set_config('role', v_me, true);
  -- Put the admin back as they were, so a failure above cannot hide later results.
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE public.profiles SET role = 'admin', is_suspended = FALSE WHERE id = v_admin;

  -- Suspended admin: must have no admin powers at all.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    PERFORM public.create_staff_invite('y-' || v_id || '@t.example', 'admin');
    v_r := v_r || E'FAIL A17 suspended admin created an admin invitation\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A17 suspended admin cannot create an invitation\n'; END;
  BEGIN
    PERFORM public.anonymise_customer(v_victim);
    v_r := v_r || E'FAIL A18 suspended admin deleted a customer\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A18 suspended admin cannot delete a customer\n'; END;
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_other;
    UPDATE public.profiles SET is_suspended = FALSE WHERE id = v_susp_admin;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  SELECT count(*) INTO v_n FROM public.profiles WHERE id <> v_susp_admin;
  v_r := v_r || format(E'%s A19 suspended admin cannot read other people''s profiles (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE (id = v_other AND role <> 'user') OR (id = v_susp_admin AND NOT is_suspended);
  v_r := v_r || format(E'%s A20 suspended admin cannot change roles or lift their own suspension (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp_chef, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id <> v_susp_chef;
  v_r := v_r || format(E'%s A21 suspended kitchen staff cannot read other people''s profiles (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  PERFORM set_config('role', v_me, true);

  -- Signed-out visitors
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('role', 'anon', true);
  BEGIN
    PERFORM public.create_staff_invite('z-' || v_id || '@t.example', 'admin');
    v_r := v_r || E'FAIL A22 signed-out visitor created an invitation\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A22 signed-out visitor cannot create an invitation\n'; END;
  BEGIN
    PERFORM public.redeem_staff_invite('ykcinv_' || repeat('0', 48), 'A B', '0710000000');
    v_r := v_r || E'FAIL A23 signed-out visitor reached the redeem function\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A23 signed-out visitor cannot redeem an invitation\n'; END;
  BEGIN
    SELECT count(*) INTO v_n FROM public.profiles;
    v_r := v_r || E'FAIL A24 signed-out visitor read profiles\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A24 signed-out visitor cannot read profiles\n'; END;
  BEGIN
    PERFORM public.signup_company_directory();
    v_r := v_r || E'FAIL A25 signed-out visitor listed companies\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS A25 signed-out visitor cannot list companies\n'; END;
  PERFORM set_config('role', v_me, true);

  -- =====================================================================
  -- B. STAFF INVITATION LINKS
  -- =====================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('  NEW-' || UPPER(v_id) || '@T.example ', 'chef');
  v_tok := v_j->>'token'; v_inv := (v_j->>'id')::UUID;
  v_r := v_r || format(E'%s B1 admin gets a link code of the expected form\n', CASE WHEN v_tok ~ '^ykcinv_[0-9a-f]{48}$' THEN 'PASS' ELSE 'FAIL' END);
  BEGIN
    PERFORM public.create_staff_invite('nobody-' || v_id || '@t.example', 'user');
    v_r := v_r || E'FAIL B2 invitation created for a role that is not staff\n';
  EXCEPTION WHEN OTHERS THEN v_r := v_r || E'PASS B2 an invitation can only be for Kitchen Staff or Admin\n'; END;
  BEGIN
    PERFORM public.create_staff_invite('cust-' || v_id || '@t.example', 'admin');
    v_r := v_r || E'FAIL B3 invitation created for a registered customer\n';
  EXCEPTION WHEN OTHERS THEN v_r := v_r || E'PASS B3 no invitation for an email that is already a registered customer\n'; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.staff_invites WHERE id = v_inv AND email = 'new-' || v_id || '@t.example'
    AND token_hash <> v_tok AND token_hash = encode(extensions.digest(v_tok, 'sha256'), 'hex') AND expires_at <= created_at + INTERVAL '5 minutes';
  v_r := v_r || format(E'%s B4 only a fingerprint of the link is stored, and it expires within 5 minutes (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- Someone else gets hold of the link.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := public.redeem_staff_invite(v_tok, 'Wrong Person', '071 000 0000');
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_other AND role = 'user';
  v_r := v_r || format(E'%s B5 a different email cannot use the link (%s)\n', CASE WHEN v_t LIKE 'invalid:%' AND v_n = 1 THEN 'PASS' ELSE 'FAIL' END, LEFT(v_t, 12));

  -- A registered customer cannot become staff through a link, even with the right one.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := public.redeem_staff_invite(v_tok, 'Customer Person', '071 000 0000');
  PERFORM set_config('role', v_me, true);
  v_r := v_r || format(E'%s B6 a registered customer cannot use a link\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);

  -- The invited person, correct email.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_new, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    PERFORM public.redeem_staff_invite(v_tok, '', '071 000 0000');
    v_r := v_r || E'FAIL B7 joined with no name\n';
  EXCEPTION WHEN OTHERS THEN v_r := v_r || E'PASS B7 name and phone are required by the server\n'; END;
  v_t := public.redeem_staff_invite(v_tok, 'New Chef', '071 000 0000');
  v_r := v_r || format(E'%s B8 the invited email joins with the invited role (%s)\n', CASE WHEN v_t = 'chef' THEN 'PASS' ELSE 'FAIL' END, LEFT(v_t, 12));
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_new;
    v_r := v_r || E'FAIL B9 new kitchen staff raised themselves to admin\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS B9 the link gives only the role the admin chose\n'; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_new AND role = 'chef' AND full_name = 'New Chef' AND company_id IS NULL;
  v_r := v_r || format(E'%s B10 the new staff profile is saved (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);
  SELECT count(*) INTO v_n FROM public.account_access_log WHERE target_user = v_new AND new_role = 'chef' AND via = 'invite';
  v_r := v_r || format(E'%s B11 joining by link is recorded (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- The same link a second time, by a second invited-looking account.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_new2, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := public.redeem_staff_invite(v_tok, 'Second Use', '071 000 0000');
  PERFORM set_config('role', v_me, true);
  v_r := v_r || format(E'%s B12 a link works once only\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);

  -- Replay: an admin removes the new staff member's role; they must not be able to take it back.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('replay-' || v_id || '@t.example', 'admin');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_replay, 'role', 'authenticated')::TEXT, true);
  v_t := public.redeem_staff_invite(v_j->>'token', 'Replay Person', '071 000 0000');
  PERFORM set_config('role', v_me, true);
  PERFORM set_config('request.jwt.claims', '', true);
  -- Simulates the admin's removal landing in a later request.
  UPDATE public.staff_invites SET used_at = used_at - INTERVAL '5 seconds' WHERE id = (v_j->>'id')::UUID;
  UPDATE public.profiles SET role = 'user' WHERE id = v_replay;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_replay, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_replay;
    v_r := v_r || E'FAIL B13 a removed admin took the role back with their used link\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS B13 a used link cannot be replayed to take a role back\n'; END;
  PERFORM set_config('role', v_me, true);

  -- Expired, cancelled and replaced links.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('new2-' || v_id || '@t.example', 'admin');
  v_tok := v_j->>'token';
  PERFORM set_config('role', v_me, true);
  PERFORM set_config('request.jwt.claims', '', true);
  UPDATE public.staff_invites SET created_at = NOW() - INTERVAL '6 minutes', expires_at = NOW() - INTERVAL '1 minute' WHERE id = (v_j->>'id')::UUID;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_new2, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := public.redeem_staff_invite(v_tok, 'Late Person', '071 000 0000');
  v_r := v_r || format(E'%s B14 an expired link is refused\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  v_j := public.create_staff_invite('new2-' || v_id || '@t.example', 'admin');
  v_tok := v_j->>'token';
  v_j := public.create_staff_invite('new2-' || v_id || '@t.example', 'chef');
  v_tok2 := v_j->>'token';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_new2, 'role', 'authenticated')::TEXT, true);
  v_t := public.redeem_staff_invite(v_tok, 'Old Link', '071 000 0000');
  v_r := v_r || format(E'%s B15 a newer invitation switches the older link off\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM public.revoke_staff_invite((v_j->>'id')::UUID);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_new2, 'role', 'authenticated')::TEXT, true);
  v_t := public.redeem_staff_invite(v_tok2, 'Cancelled Link', '071 000 0000');
  v_r := v_r || format(E'%s B16 a cancelled link is refused\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_new2 AND role = 'user';
  v_r := v_r || format(E'%s B17 none of the refused links changed the account (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- Email not confirmed.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('unconf-' || v_id || '@t.example', 'admin');
  PERFORM set_config('role', v_me, true);
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.profiles (id, email, role) VALUES (v_unconf, 'unconf-' || v_id || '@t.example', 'user') ON CONFLICT (id) DO NOTHING;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_unconf, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_t := public.redeem_staff_invite(v_j->>'token', 'Unconfirmed Person', '071 000 0000');
  v_r := v_r || format(E'%s B18 an account whose email was never confirmed cannot use a link\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);
  PERFORM set_config('role', v_me, true);

  -- Forged profile email: an account with no profile row writes one carrying the invited email.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('victim-' || v_id || '@t.example', 'admin');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_spoof, 'role', 'authenticated')::TEXT, true);
  BEGIN
    INSERT INTO public.profiles (id, email, role, is_suspended) VALUES (v_spoof, 'victim-' || v_id || '@t.example', 'admin', FALSE);
  EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN
    v_t := public.redeem_staff_invite(v_j->>'token', 'Forged Person', '071 000 0000');
  EXCEPTION WHEN OTHERS THEN v_t := 'invalid: raised'; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_spoof AND (role <> 'user' OR email <> 'spoof-' || v_id || '@t.example');
  v_r := v_r || format(E'%s B19 a profile cannot be created with someone else''s email or a staff role (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  v_r := v_r || format(E'%s B20 a forged profile email does not unlock an invitation\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);

  -- Guessing: the sixth wrong code within 15 minutes is refused outright.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_guess, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  FOR v_n IN 1..5 LOOP
    v_t := public.redeem_staff_invite('ykcinv_' || repeat(v_n::TEXT, 48), 'Guess Person', '071 000 0000');
  END LOOP;
  BEGIN
    v_t := public.redeem_staff_invite('ykcinv_' || repeat('6', 48), 'Guess Person', '071 000 0000');
    v_r := v_r || E'FAIL B21 unlimited guesses allowed\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS B21 guessing is cut off after 5 wrong tries\n'; END;
  PERFORM set_config('role', v_me, true);

  -- Three tries from the wrong account cancel a real link.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_j := public.create_staff_invite('binder-' || v_id || '@t.example', 'chef');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::TEXT, true);
  FOR v_n IN 1..3 LOOP
    v_t := public.redeem_staff_invite(v_j->>'token', 'Thief', '071 000 0000');
  END LOOP;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_binder, 'role', 'authenticated')::TEXT, true);
  v_t := public.redeem_staff_invite(v_j->>'token', 'Right Person', '071 000 0000');
  v_r := v_r || format(E'%s B22 a link tried 3 times from the wrong account is cancelled\n', CASE WHEN v_t LIKE 'invalid:%' THEN 'PASS' ELSE 'FAIL' END);

  -- A suspended account cannot join the team.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::TEXT, true);
  v_j := public.create_staff_invite('suspnew-' || v_id || '@t.example', 'chef');
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp_new, 'role', 'authenticated')::TEXT, true);
  BEGIN
    v_t := public.redeem_staff_invite(v_j->>'token', 'Suspended Person', '071 000 0000');
  EXCEPTION WHEN OTHERS THEN v_t := 'invalid: raised'; END;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_susp_new AND role = 'user';
  v_r := v_r || format(E'%s B23 a suspended account cannot use a link (%s)\n', CASE WHEN v_t LIKE 'invalid:%' AND v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- =====================================================================
  -- C. CUSTOMER SIGN-UP: the details step
  -- =====================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_binder, 'role', 'authenticated')::TEXT, true);
  PERFORM set_config('role', 'authenticated', true);
  v_n := jsonb_array_length(public.signup_company_directory());
  v_r := v_r || format(E'%s C1 a verified newcomer can list companies to join (%s)\n', CASE WHEN v_n >= 1 THEN 'PASS' ELSE 'FAIL' END, v_n);
  v_r := v_r || format(E'%s C2 the sign-up list leaves out closed companies and commercial terms\n',
    CASE WHEN public.signup_company_directory()::TEXT NOT LIKE '%Onboard closed%'
          AND public.signup_company_directory()::TEXT NOT LIKE '%discount%'
          AND public.signup_company_directory()::TEXT NOT LIKE '%subsidy%' THEN 'PASS' ELSE 'FAIL' END);
  BEGIN
    UPDATE public.profiles SET company_id = v_co_off, location_name = 'Closed HQ' WHERE id = v_binder;
    v_r := v_r || E'FAIL C3 joined a closed company\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS C3 a closed company cannot be joined\n'; END;
  BEGIN
    UPDATE public.profiles SET company_id = v_co, location_name = 'Made-up site' WHERE id = v_binder;
    v_r := v_r || E'FAIL C4 joined with a made-up delivery site\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS C4 only the company''s real delivery sites are accepted\n'; END;
  UPDATE public.profiles SET company_id = v_co, location_name = 'HQ', building_name = 'Forged Building', role = 'user' WHERE id = v_binder;
  PERFORM set_config('role', v_me, true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_binder AND company_id = v_co AND building_name = 'Tower A' AND role = 'user';
  v_r := v_r || format(E'%s C5 a newcomer joins a company; the address comes from the company record (%s)\n', CASE WHEN v_n = 1 THEN 'PASS' ELSE 'FAIL' END, v_n);
  PERFORM set_config('role', 'authenticated', true);
  BEGIN
    UPDATE public.profiles SET company_id = v_co_off WHERE id = v_binder;
    v_r := v_r || E'FAIL C6 customer moved company after registering\n';
  EXCEPTION WHEN insufficient_privilege THEN v_r := v_r || E'PASS C6 the company cannot be changed after registering\n'; END;
  v_n := jsonb_array_length(public.signup_company_directory());
  v_r := v_r || format(E'%s C7 a registered customer no longer gets the sign-up list (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);

  -- A registered customer cannot then be invited or turned into staff by a link.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp_new, 'role', 'authenticated')::TEXT, true);
  BEGIN
    UPDATE public.profiles SET company_id = v_co, location_name = 'HQ' WHERE id = v_susp_new;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  v_n := jsonb_array_length(public.signup_company_directory());
  PERFORM set_config('role', v_me, true);
  v_r := v_r || format(E'%s C8 a suspended account gets no company list (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_susp_new AND company_id IS NOT NULL;
  v_r := v_r || format(E'%s C9 a suspended account cannot finish registering (%s)\n', CASE WHEN v_n = 0 THEN 'PASS' ELSE 'FAIL' END, v_n);

  RAISE EXCEPTION '%', v_r;
END$$;
