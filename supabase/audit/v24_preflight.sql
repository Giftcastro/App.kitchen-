-- READ ONLY. Run after v23 and before migration_v24_options_notifications_moves.sql. Changes nothing.

-- 1. v23 must be applied first. Expect v23 listed (and v24 not yet).
SELECT version, applied_at FROM public.applied_migrations
WHERE version IN ('v23_meal_discounts', 'v24_options_notifications_moves');

-- 2. Nothing from v24 exists yet. Expect three NULLs and no column.
SELECT to_regclass('public.option_groups') AS option_groups,
       to_regclass('public.option_choices') AS option_choices,
       to_regclass('public.dish_option_groups') AS dish_option_groups;
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'selected_options';

-- 3. The checkout lines v24 changes are present exactly once each. Expect seven rows with 1.
SELECT m AS marker, (LENGTH(d) - LENGTH(REPLACE(d, m, ''))) / LENGTH(m) AS times_found
FROM (SELECT pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure) AS d) f,
     UNNEST(ARRAY[
       '  v_lines JSONB;',
       '      v_selected := ''[]''::jsonb;',
       '      -- Add-on prices always come from the category, never the client.',
       '''allergy_notes'', NULLIF(LEFT(TRIM(v_item ->> ''allergyNotes''), 500), '''')',
       'selected_add_ons, allergy_notes',
       'COALESCE(l.selected_add_ons, ''[]''::jsonb), l.allergy_notes',
       'selected_add_ons JSONB, allergy_notes TEXT'
     ]) AS m;

-- 4. Staff accounts currently pointed at a client company (from the old "Simulate Company",
--    which saved the pick to the profile). After v24 staff cannot change their own company;
--    the app always shows them at Your Kitchen Co. Listed for your information only.
SELECT p.full_name, p.email, p.role, c.name AS company_on_profile, p.location_name
FROM public.profiles p LEFT JOIN public.companies c ON c.id = p.company_id
WHERE p.role::TEXT IN ('admin', 'chef') AND p.company_id IS NOT NULL;

-- 5. Messages are sent through broadcast_messages. Expect the columns v24 writes.
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'broadcast_messages'
  AND column_name IN ('title', 'message', 'target_audience', 'is_active', 'recipient_count');
