-- v23 meal discount tests. LOCAL ONLY. Run via run_local_tests.sh, after 10_tests.sql.
\set QUIET on
CREATE OR REPLACE FUNCTION pg_temp.check(label TEXT, ok BOOLEAN) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN RAISE NOTICE '% %', CASE WHEN COALESCE(ok, FALSE) THEN 'PASS' ELSE 'FAIL' END, label; END $$;
CREATE OR REPLACE FUNCTION pg_temp.fails(label TEXT, stmt TEXT, pattern TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE stmt; RAISE NOTICE 'FAIL % (no error)', label;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM ~* pattern THEN RAISE NOTICE 'PASS % -> %', label, LEFT(SQLERRM, 90);
    ELSE RAISE NOTICE 'FAIL % (wrong error: %)', label, SQLERRM; END IF;
  END;
END $$;

ALTER TABLE companies ADD COLUMN IF NOT EXISTS flat_fee_amount NUMERIC;
-- A second company and two customers of their own, so the v21 tests' orders do not interfere.
INSERT INTO auth.users VALUES ('eeeeeeee-0000-0000-0000-000000000001'), ('ffffffff-0000-0000-0000-000000000001');
INSERT INTO companies (id, name, delivery_fee_mode, discount_type, discount_value, meal_subsidy_amount)
VALUES ('22222222-2222-2222-2222-222222222222', 'DiscountCo', 'free', 'percentage', 10, 20);
INSERT INTO delivery_locations (company_id, location_name) VALUES ('22222222-2222-2222-2222-222222222222', 'F1');
INSERT INTO profiles (id, role, company_id, email) VALUES
 ('eeeeeeee-0000-0000-0000-000000000001', 'user', '22222222-2222-2222-2222-222222222222', 'e@x'),
 ('ffffffff-0000-0000-0000-000000000001', 'user', '22222222-2222-2222-2222-222222222222', 'f@x');

CREATE TABLE public.t23 AS SELECT customer_order_horizon() AS h;
GRANT SELECT ON public.t23 TO authenticated;
CREATE OR REPLACE FUNCTION pg_temp.cart(qty INT) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(
    jsonb_build_object('date', (SELECT h FROM public.t23), 'items', jsonb_build_array(jsonb_build_object('menuItemId', 'salad1', 'quantity', qty)))))
$$;

-- ===== Who can see and set a personal discount =====
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
INSERT INTO personal_discounts (user_id, discount_type, discount_value, note, set_by)
VALUES ('eeeeeeee-0000-0000-0000-000000000001', 'percentage', 5, '  Long service  ', 'cccccccc-0000-0000-0000-000000000001');
SELECT pg_temp.check('admin can give a personal discount; set_by is the admin, note trimmed',
  (SELECT set_by = 'aaaaaaaa-0000-0000-0000-000000000001' AND note = 'Long service' FROM personal_discounts WHERE user_id = 'eeeeeeee-0000-0000-0000-000000000001'));
SELECT pg_temp.fails('over 100% refused', $q$INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'percentage', 150)$q$, 'personal_discounts_value');
SELECT pg_temp.fails('zero refused', $q$INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'fixed_zar', 0)$q$, 'personal_discounts_value');
SELECT pg_temp.fails('unknown type refused', $q$INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'free', 5)$q$, 'personal_discounts_type');
RESET ROLE;

SET ROLE authenticated; SELECT set_config('test.uid', 'eeeeeeee-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('a customer sees their own discount', (SELECT COUNT(*) = 1 FROM personal_discounts));
DO $t$ DECLARE n INT; BEGIN UPDATE personal_discounts SET discount_value = 90; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('a customer cannot raise their own discount (0 rows)', n = 0); END $t$;
DO $t$ DECLARE n INT; BEGIN DELETE FROM personal_discounts; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('a customer cannot delete it (0 rows)', n = 0); END $t$;
RESET ROLE;

SET ROLE authenticated; SELECT set_config('test.uid', 'ffffffff-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('another customer cannot see it', (SELECT COUNT(*) = 0 FROM personal_discounts));
SELECT pg_temp.fails('a customer cannot give themselves one', $q$INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'percentage', 50)$q$, 'row-level security');
RESET ROLE;

SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('kitchen staff cannot see personal discounts', (SELECT COUNT(*) = 0 FROM personal_discounts));
SELECT pg_temp.fails('kitchen staff cannot give one', $q$INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'percentage', 50)$q$, 'row-level security');
RESET ROLE;

-- ===== Checkout =====
-- Greek Salad R90. Company 10% (R9) + subsidy R20 + personal 5% of R90 (R4.50) = R33.50 off.
SET ROLE authenticated; SELECT set_config('test.uid', 'eeeeeeee-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('company 10% + R20 subsidy + personal 5%: pays R56.50',
  (SELECT (create_checkout(pg_temp.cart(1)) ->> 'amount')::NUMERIC = 56.50));
RESET ROLE;
SELECT pg_temp.check('order keeps each reduction, and the VAT inside the total',
  (SELECT item_subtotal = 90 AND company_discount_zar = 9 AND meal_subsidy_zar = 20 AND personal_discount_type = 'percentage'
          AND personal_discount_value = 5 AND personal_discount_zar = 4.5 AND discount_zar = 33.5 AND total_amount = 56.5
          AND vat_amount = 7.37 AND item_subtotal - discount_zar + delivery_fee = total_amount
   FROM orders WHERE user_id = 'eeeeeeee-0000-0000-0000-000000000001' ORDER BY created_at DESC LIMIT 1));

SET ROLE authenticated; SELECT set_config('test.uid', 'ffffffff-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('colleague with no personal discount: company 10% + subsidy only, pays R61',
  (SELECT (create_checkout(pg_temp.cart(1)) ->> 'amount')::NUMERIC = 61));
RESET ROLE;
SELECT pg_temp.check('colleague order has no personal discount recorded',
  (SELECT personal_discount_type IS NULL AND personal_discount_zar = 0 AND discount_zar = 29
   FROM orders WHERE user_id = 'ffffffff-0000-0000-0000-000000000001' ORDER BY created_at DESC LIMIT 1));

-- Each day is its own order: two days, each with the full subsidy.
SET ROLE authenticated; SELECT set_config('test.uid', 'ffffffff-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('two days: each day gets its own discount and subsidy (2 x R61)',
  (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(
     jsonb_build_object('date', d1, 'items', '[{"menuItemId":"salad1","quantity":1}]'::jsonb),
     jsonb_build_object('date', d2, 'items', '[{"menuItemId":"salad1","quantity":1}]'::jsonb)))) ->> 'amount')::NUMERIC = 122
   FROM (SELECT MAX(d)::DATE AS d1 FROM generate_series(CURRENT_DATE + 3, (SELECT h FROM t23) - 1, '1 day') d
         WHERE EXTRACT(ISODOW FROM d) < 6 AND NOT EXISTS (SELECT 1 FROM public_holidays ph WHERE ph.holiday_date = d::DATE)) a,
        (SELECT h AS d2 FROM t23) b));
RESET ROLE;

-- Never below R0 on the meals; the delivery fee is never discounted.
UPDATE personal_discounts SET discount_type = 'fixed_zar', discount_value = 500 WHERE user_id = 'eeeeeeee-0000-0000-0000-000000000001';
UPDATE companies SET delivery_fee_mode = 'flat', flat_fee_amount = 30 WHERE id = '22222222-2222-2222-2222-222222222222';
DELETE FROM payment_intents;
SET ROLE authenticated; SELECT set_config('test.uid', 'eeeeeeee-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('discounts larger than the meals stop at R0: pays only the R30 delivery fee',
  (SELECT (create_checkout(pg_temp.cart(1)) ->> 'amount')::NUMERIC = 30));
RESET ROLE;
SELECT pg_temp.check('personal Rand discount capped at what was left (R61)',
  (SELECT personal_discount_zar = 61 AND discount_zar = 90 AND total_amount = 30
   FROM orders WHERE user_id = 'eeeeeeee-0000-0000-0000-000000000001' ORDER BY created_at DESC LIMIT 1));

UPDATE companies SET delivery_fee_mode = 'free' WHERE id = '22222222-2222-2222-2222-222222222222';
SET ROLE authenticated; SELECT set_config('test.uid', 'eeeeeeee-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('fully covered with free delivery: below the PayFast minimum', 'SELECT create_checkout(pg_temp.cart(1))', 'payment minimum');
RESET ROLE;

-- Removing the personal discount takes effect on the next checkout.
DELETE FROM personal_discounts WHERE user_id = 'eeeeeeee-0000-0000-0000-000000000001';
DELETE FROM payment_intents;
SET ROLE authenticated; SELECT set_config('test.uid', 'eeeeeeee-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('personal discount removed: company and subsidy only again (R61)',
  (SELECT (create_checkout(pg_temp.cart(1)) ->> 'amount')::NUMERIC = 61));
RESET ROLE;

SELECT pg_temp.check('v23 recorded once', (SELECT COUNT(*) = 1 FROM applied_migrations WHERE version = 'v23_meal_discounts'));
SELECT pg_temp.fails('subsidy cannot be negative', $q$UPDATE companies SET meal_subsidy_amount = -5$q$, 'meal_subsidy_range');
