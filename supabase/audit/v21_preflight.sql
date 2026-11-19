-- v21 preflight. READ ONLY: changes nothing. Run each query on production before v21 and
-- check the expected result in the comment above it.
--
-- If the last v21 attempt failed inside DataGrip, first run:  ROLLBACK;
-- (a failed BEGIN ... COMMIT leaves the session in an aborted transaction; nothing was saved).

-- 1. v17 is in place (expect: one row per name, 3 rows).
SELECT proname FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN ('cycle_week_for_date', 'admin_set_cycle_week', 'sync_cycle_active_flag')
ORDER BY 1;

-- 2. v17 ran twice safely: the schedule still has its rows, no duplicates (expect: starts_on unique,
--    usually one row), and each job is listed once.
SELECT * FROM public.cycle_schedule ORDER BY starts_on;
SELECT jobname, schedule, active FROM cron.job WHERE jobname IN ('purge-abandoned-checkouts', 'sync-cycle-week');

-- 3. Nothing from the failed v21 attempt was saved (expect: all NULL / false).
SELECT to_regclass('public.cycle_weeks') AS cycle_weeks,
       to_regclass('public.cycle_dishes') AS cycle_dishes,
       to_regclass('public.dietary_tags') AS dietary_tags,
       EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'cycle_dish_id') AS cycle_dish_id,
       EXISTS (SELECT 1 FROM public.applied_migrations WHERE version = 'v21_modular_chefs_cycle') AS v21_recorded;

-- 4. Tables v21 reads or extends, with their columns (compare with the v21 file; send the output
--    if anything looks different).
SELECT table_name, string_agg(column_name || ' ' || data_type || CASE WHEN is_nullable = 'NO' THEN ' NOT NULL' ELSE '' END,
                              ', ' ORDER BY ordinal_position) AS columns
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('public_holidays', 'cycle_schedule', 'cycle_rotations', 'cycle_day_plans', 'menu_categories', 'menu_items', 'order_items')
GROUP BY table_name ORDER BY table_name;

-- 5. Objects v21 creates must not already exist with another meaning (expect: no rows).
SELECT 'function' AS kind, proname AS name FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN ('touch_updated_at', 'check_dietary_tags', 'cascade_dietary_tag_change', 'guard_cycle_day_dishes',
                  'customer_order_horizon', 'cycle_first_editable_monday', 'cycle_week_is_locked',
                  'cycle_begin_structural_change', 'admin_add_cycle_week', 'admin_remove_cycle_week',
                  'admin_move_cycle_week', 'admin_update_cycle_week')
UNION ALL
SELECT 'trigger', tgname FROM pg_trigger WHERE tgname IN ('trg_menu_items_tags', 'trg_cycle_dishes_tags', 'trg_guard_cycle_day_dishes');

-- 6. Holidays already there (expect: 40 rows, 2025-2027; v21 keeps them and fills any gap).
SELECT EXTRACT(YEAR FROM holiday_date) AS year, COUNT(*) FROM public.public_holidays GROUP BY 1 ORDER BY 1;

-- 7. Dietary tags already on dishes; each becomes an entry in the new list (no error expected).
SELECT DISTINCT UNNEST(dietary_tags) AS tag FROM public.menu_items ORDER BY 1;

-- 8. Rules on the cycle tables today (for the record).
SELECT tablename, policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('cycle_day_plans', 'cycle_rotations', 'cycle_schedule', 'public_holidays')
ORDER BY 1, 2;
