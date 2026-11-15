-- YKC V19 PREFLIGHT. Read-only: changes nothing. Run each query and review the rows.
-- Run before migration_v19_onboarding_hardening.sql. Every query should return what its note says.

-- 1. Everyone with staff access. Expect only people you know. Any address you do not
--    control (for example a sample account from an old seed file) can be signed into by
--    whoever owns that mailbox, using "forgot password" or the 8-digit code.
SELECT p.role, p.email, p.full_name, p.is_suspended, p.created_at, u.last_sign_in_at
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id
WHERE p.role IN ('admin', 'chef')
ORDER BY p.role, p.created_at;

-- 2. Sample accounts from schema_v1_complete.sql. Expect no rows on production.
SELECT u.id, u.email, p.role, u.last_sign_in_at
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE LOWER(u.email) IN (
  'ingrid@kyc.com', 'chef@kitchenco.co.za', 'ahmed.maseko@ecogra.org',
  'anele.mthembu@rclfoods.com', 'tamryn.louw@tataafrica.com'
)
   OR u.id::TEXT LIKE 'a0000000-0000-0000-0000-%';

-- 3. Profiles whose email differs from the sign-in email. Expect no rows.
--    v19 stops new ones; existing ones must be corrected by hand.
SELECT p.id, p.email AS profile_email, u.email AS sign_in_email, p.role
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE LOWER(p.email) IS DISTINCT FROM LOWER(u.email);

-- 4. Confirmed accounts with no profile row. Expect no rows.
SELECT u.id, u.email, u.email_confirmed_at
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE u.email_confirmed_at IS NOT NULL AND p.id IS NULL;

-- 5. Staff who are suspended. Until v19 runs, these accounts still have full staff powers.
SELECT p.role, p.email, p.full_name FROM public.profiles p
WHERE p.role IN ('admin', 'chef') AND p.is_suspended;

-- 6. Active admins. Expect at least two, so one can restore the other.
SELECT COUNT(*) AS active_admins FROM public.profiles WHERE role = 'admin' AND NOT is_suspended;

-- 7. The three older role helpers and their parameter names. v19 rebuilds them in place.
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('is_admin', 'is_chef', 'has_role');
