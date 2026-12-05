-- READ ONLY. Run before migration_v23_meal_discounts.sql. Changes nothing.
-- (If DataGrip shows a failed transaction from an earlier attempt, run ROLLBACK; first.)

-- 1. v21 must be applied first. Expect one row.
SELECT version, applied_at FROM public.applied_migrations WHERE version IN ('v21_modular_chefs_cycle', 'v23_meal_discounts');

-- 2. IMPORTANT. What every company will get from v23 onwards. Until now the Meal Subsidy was
--    saved but ignored; after v23 any amount here comes off each day's meals. Set it to 0 in
--    Admin > Companies > Financials first for any company that should not have one.
SELECT name, is_active, discount_type, discount_value, meal_subsidy_amount, delivery_fee_mode
FROM public.companies
ORDER BY (COALESCE(meal_subsidy_amount, 0) > 0) DESC, name;

-- 3. Values the new rule refuses (a subsidy below 0 or above R1000). Expect no rows.
SELECT name, meal_subsidy_amount FROM public.companies
WHERE meal_subsidy_amount < 0 OR meal_subsidy_amount > 1000;

-- 4. Nothing from v23 exists yet. Expect: personal_discounts table missing (NULL) and no new order columns.
SELECT to_regclass('public.personal_discounts') AS personal_discounts_table;
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'orders'
  AND column_name IN ('company_discount_zar', 'meal_subsidy_zar', 'personal_discount_type', 'personal_discount_value', 'personal_discount_zar');

-- 5. The checkout lines v23 changes are present exactly once each. Expect five rows with 1.
SELECT m AS marker, (LENGTH(d) - LENGTH(REPLACE(d, m, ''))) / LENGTH(m) AS times_found
FROM (SELECT pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure) AS d) f,
     UNNEST(ARRAY[
       '  v_lines JSONB;',
       'v_company_id := v_profile.company_id;',
       'v_total := ROUND(GREATEST(v_subtotal - v_discount, 0) + v_fee, 2);',
       'discount_zar, delivery_fee, vat_amount, total_amount',
       'v_discount, v_fee, 0, v_total'
     ]) AS m;
