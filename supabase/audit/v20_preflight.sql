-- YKC V20 PREFLIGHT. Read-only: changes nothing. Run each query and keep the output.
-- Purpose: find the rule that let suspended staff read profiles after v19, and check
-- whether the same kind of rule gives suspended staff anything else.

-- 1. Every rule on profiles. One of the SELECT rows explains checks A19 and A21.
SELECT policyname, permissive, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'profiles'
ORDER BY cmd, policyname;

-- 2. Functions that read a person's role but never look at is_suspended.
--    Expect no rows. Any function listed still treats a suspended admin or chef as staff.
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prokind = 'f'
  AND pg_get_functiondef(p.oid) ILIKE '%profiles%'
  AND pg_get_functiondef(p.oid) ~* 'role\s*(=|in\s*\(|<>|::)'
  AND pg_get_functiondef(p.oid) NOT ILIKE '%is_suspended%'
  AND pg_get_functiondef(p.oid) NOT ILIKE '%current_user_is_admin()%'
  AND pg_get_functiondef(p.oid) NOT ILIKE '%current_user_is_staff()%'
  AND pg_get_functiondef(p.oid) NOT ILIKE '%is_admin(%'
ORDER BY p.proname;

-- 3. Rules on any table that decide by role without one of the rebuilt helpers:
--    a role read straight from profiles, or from the sign-in token.
--    Expect no rows. Each row is a rule a suspended staff member may still pass.
SELECT tablename, policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
  AND (COALESCE(qual, '') || ' ' || COALESCE(with_check, '')) ~* '(profiles\.role|\mrole\M\s*=\s*''(admin|chef)|jwt\(\)|user_metadata|app_metadata|\(true\)|^true$)'
ORDER BY tablename, policyname;
