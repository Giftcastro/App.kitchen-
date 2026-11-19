-- v21 rules tests. LOCAL ONLY: creates users and orders. Run via run_local_tests.sh.
-- v21 rules tests. Dates are worked out from the moment the tests run, so they pass any day.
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

INSERT INTO auth.users VALUES ('aaaaaaaa-0000-0000-0000-000000000001'),('cccccccc-0000-0000-0000-000000000001'),('dddddddd-0000-0000-0000-000000000001');
INSERT INTO companies (id, name) VALUES ('11111111-1111-1111-1111-111111111111', 'TestCo');
INSERT INTO delivery_locations (company_id, location_name) VALUES ('11111111-1111-1111-1111-111111111111', 'F1');
INSERT INTO profiles (id, role, company_id, email) VALUES
 ('aaaaaaaa-0000-0000-0000-000000000001', 'admin', NULL, 'a@x'),
 ('cccccccc-0000-0000-0000-000000000001', 'user', '11111111-1111-1111-1111-111111111111', 'c@x'),
 ('dddddddd-0000-0000-0000-000000000001', 'chef', NULL, 'k@x');

-- F: first Monday customers cannot see. L: last Monday they can. H: last day they can order.
CREATE TABLE public.t_d AS
SELECT f AS f, f - 7 AS l, customer_order_horizon() AS h,
       DATE_TRUNC('week', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE)::DATE AS this_monday,
       cycle_week_for_date(f - 7) AS wk_l, tue, cycle_week_for_date(tue) AS wk_tue, cycle_week_for_date(f) AS wk_f, cycle_week_for_date(f + 7) AS wk_after
FROM (SELECT cycle_first_editable_monday() AS f,
  (SELECT MAX(d)::DATE FROM generate_series(CURRENT_DATE + 3, customer_order_horizon(), '1 day') d WHERE EXTRACT(ISODOW FROM d) = 2) AS tue) x;
CREATE TABLE public.t_before_weeks AS
SELECT d::date AS monday, cycle_week_for_date(d::date) AS wk
FROM t_d, generate_series(t_d.this_monday, t_d.l, '7 days') d;
CREATE TABLE public.t_ids AS
SELECT
 (SELECT 'cyc_' || p.id FROM cycle_day_dishes p JOIN cycle_dishes d ON d.id = p.dish_id, t_d WHERE p.week_id = t_d.wk_l AND p.day_name = 'Monday' AND p.category_id = 'cat_chefs_main') AS l_main,
 (SELECT d.id FROM cycle_day_dishes p JOIN cycle_dishes d ON d.id = p.dish_id, t_d WHERE p.week_id = t_d.wk_l AND p.day_name = 'Monday' AND p.category_id = 'cat_chefs_main') AS l_main_dish,
 (SELECT 'cyc_' || p.id FROM cycle_day_dishes p, t_d WHERE p.week_id = t_d.wk_tue AND p.day_name = 'Tuesday' AND p.category_id = 'cat_chefs_veg') AS l_tue_veg;
GRANT SELECT ON public.t_d, public.t_before_weeks, public.t_ids TO authenticated;
SELECT pg_temp.check('setup: last visible week is locked, first unseen is not',
  (SELECT cycle_week_is_locked(wk_l) AND NOT cycle_week_is_locked(wk_f) FROM t_d));

-- ===== As a customer =====
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('customer cannot set week', 'SELECT admin_set_cycle_week(5)', 'only admins');
SELECT pg_temp.fails('customer cannot remove week', 'SELECT admin_remove_cycle_week(5)', 'only admins');
SELECT pg_temp.fails('customer cannot add week', $q$SELECT admin_add_cycle_week('x','y')$q$, 'only admins');
SELECT pg_temp.fails('customer cannot move week', 'SELECT admin_move_cycle_week(5, 1)', 'only admins');
SELECT pg_temp.fails('customer cannot rename week', $q$SELECT admin_update_cycle_week(5, 'x', 'y')$q$, 'only admins');
SELECT pg_temp.fails('customer cannot write weeks directly', 'UPDATE cycle_weeks SET position = 99', 'permission denied');
SELECT pg_temp.fails('customer cannot insert dish', $q$INSERT INTO cycle_dishes (name, price_regular) VALUES ('Hack', 1)$q$, 'row-level security');
DO $t$ DECLARE n INT; BEGIN UPDATE cycle_dishes SET price_regular = 1; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('customer cannot change a dish price (0 rows)', n = 0); END $t$;
SELECT pg_temp.fails('customer cannot delete a dish', 'DELETE FROM cycle_dishes', 'permission denied');
SELECT pg_temp.fails('customer cannot add a tag', $q$INSERT INTO dietary_tags (name) VALUES ('Hack')$q$, 'row-level security');
SELECT pg_temp.fails('customer cannot write schedule', $q$INSERT INTO cycle_schedule VALUES ('2027-03-01', 1)$q$, 'permission denied');
SELECT pg_temp.fails('customer cannot edit old plans', $q$UPDATE cycle_day_plans SET main_meal = 'x'$q$, 'permission denied');
SELECT pg_temp.fails('customer cannot call internal pin function', 'SELECT cycle_begin_structural_change()', 'permission denied');
SELECT pg_temp.fails('customer cannot add holiday', $q$INSERT INTO public_holidays (holiday_date, name, year) VALUES ('2026-11-27', 'Fake', 2026)$q$, 'row-level security');
RESET ROLE;

-- ===== As kitchen staff =====
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('chef cannot remove week', 'SELECT admin_remove_cycle_week(5)', 'only admins');
SELECT pg_temp.fails('chef cannot place a dish', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_f, 'Monday', 'cat_chefs_main', id FROM cycle_dishes, t_d LIMIT 1$q$, 'row-level security');
RESET ROLE;

-- ===== As admin =====
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('locked week: cannot add a dish', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_l, 'Monday', 'cat_chefs_main', d.id FROM cycle_dishes d, t_d WHERE d.name LIKE 'Healthy%' LIMIT 1$q$, 'locked');
SELECT pg_temp.fails('locked week: cannot remove a dish', 'DELETE FROM cycle_day_dishes USING t_d WHERE week_id = t_d.wk_l', 'locked');
SELECT pg_temp.fails('locked week: cannot move a dish into it', $q$UPDATE cycle_day_dishes SET week_id = t_d.wk_l FROM t_d WHERE week_id = t_d.wk_f AND day_name = 'Monday'$q$, 'locked');
DO $t$ DECLARE n INT; BEGIN
  INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id)
  SELECT t_d.wk_f, 'Monday', 'cat_chefs_healthy', d.id FROM cycle_dishes d, t_d WHERE d.name = 'Butter Chicken Curry';
  GET DIAGNOSTICS n = ROW_COUNT; PERFORM pg_temp.check('unseen week: can add a dish', n = 1); END $t$;
DO $t$ DECLARE n INT; BEGIN
  DELETE FROM cycle_day_dishes USING t_d WHERE week_id = t_d.wk_f AND day_name = 'Friday';
  GET DIAGNOSTICS n = ROW_COUNT; PERFORM pg_temp.check('unseen week: can remove dishes', n > 0); END $t$;
SELECT pg_temp.fails('only Chef''s Choice categories', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_f, 'Tuesday', 'cat_salad', id FROM cycle_dishes, t_d LIMIT 1$q$, 'Chef''s Choice category');
SELECT pg_temp.fails('not the hidden parent category', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_f, 'Tuesday', 'cat_chefs_choice', id FROM cycle_dishes, t_d LIMIT 1$q$, 'Chef''s Choice category');
SELECT pg_temp.fails('no weekend days', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_f, 'Saturday', 'cat_chefs_main', id FROM cycle_dishes, t_d LIMIT 1$q$, 'check constraint');
DO $t$ DECLARE n INT; BEGIN
  UPDATE cycle_dishes SET price_regular = 95, price_large = 120 WHERE id = (SELECT l_main_dish FROM t_ids);
  GET DIAGNOSTICS n = ROW_COUNT; PERFORM pg_temp.check('dish price editable even in a locked week', n = 1); END $t$;
SELECT pg_temp.fails('unknown dietary tag refused', $q$UPDATE cycle_dishes SET dietary_tags = '{Keto}' WHERE id = (SELECT l_main_dish FROM t_ids)$q$, 'unknown dietary tag');
SELECT pg_temp.fails('unknown tag refused on standard menu', $q$UPDATE menu_items SET dietary_tags = '{Keto}' WHERE id = 'salad1'$q$, 'unknown dietary tag');
SELECT pg_temp.fails('price must be positive', $q$UPDATE cycle_dishes SET price_regular = 0 WHERE id = (SELECT l_main_dish FROM t_ids)$q$, 'check constraint');
SELECT pg_temp.fails('duplicate tag name (any case)', $q$INSERT INTO dietary_tags (name) VALUES ('halaal')$q$, 'duplicate');
INSERT INTO dietary_tags (name) VALUES ('Keto');
UPDATE cycle_dishes SET dietary_tags = '{Keto,Halaal}' WHERE id = (SELECT l_main_dish FROM t_ids);
UPDATE dietary_tags SET name = 'Ketogenic' WHERE name = 'Keto';
SELECT pg_temp.check('renaming a tag updates dishes', (SELECT dietary_tags = '{Ketogenic,Halaal}' FROM cycle_dishes WHERE id = (SELECT l_main_dish FROM t_ids)));
UPDATE dietary_tags SET name = 'Vegetarian (V)' WHERE name = 'Vegetarian';
SELECT pg_temp.check('renaming a tag updates standard menu too', (SELECT 'Vegetarian (V)' = ANY(dietary_tags) FROM menu_items WHERE id = 'salad1'));
DELETE FROM dietary_tags WHERE name = 'Ketogenic';
SELECT pg_temp.check('deleting a tag removes it from dishes', (SELECT dietary_tags = '{Halaal}' FROM cycle_dishes WHERE id = (SELECT l_main_dish FROM t_ids)));

SELECT pg_temp.fails('cannot remove a visible week', 'SELECT admin_remove_cycle_week(wk_l) FROM t_d', 'customer calendar');
SELECT pg_temp.check('remove first unseen week: applies from first unseen Monday', (SELECT admin_remove_cycle_week(wk_f) = f FROM t_d));
SELECT pg_temp.check('visible weeks unchanged after removal', NOT EXISTS (SELECT 1 FROM t_before_weeks b WHERE cycle_week_for_date(b.monday) <> b.wk));
SELECT pg_temp.check('first unseen Monday now runs the following week', (SELECT cycle_week_for_date(f) = wk_after FROM t_d));
SELECT pg_temp.fails('cannot place dishes in a removed week', $q$INSERT INTO cycle_day_dishes (week_id, day_name, category_id, dish_id) SELECT t_d.wk_f, 'Tuesday', 'cat_chefs_main', id FROM cycle_dishes, t_d LIMIT 1$q$, 'removed');
SELECT pg_temp.fails('cannot set a removed week', 'SELECT admin_set_cycle_week(wk_f) FROM t_d', 'active week');
SELECT pg_temp.check('choose the week for the first unseen Monday', (SELECT admin_set_cycle_week(wk_l) = f FROM t_d));
SELECT pg_temp.check('first unseen Monday runs the chosen week', (SELECT cycle_week_for_date(f) = wk_l FROM t_d));
SELECT pg_temp.check('visible weeks unchanged after choosing', NOT EXISTS (SELECT 1 FROM t_before_weeks b WHERE cycle_week_for_date(b.monday) <> b.wk));
SELECT pg_temp.check('move a week: applies from first unseen Monday', (SELECT admin_move_cycle_week(wk_after, 1) = f FROM t_d));
SELECT pg_temp.check('visible weeks unchanged after move', NOT EXISTS (SELECT 1 FROM t_before_weeks b WHERE cycle_week_for_date(b.monday) <> b.wk));
SELECT pg_temp.check('add a week copying another', (SELECT admin_add_cycle_week('Festive', 'Year end', wk_after) = 9 FROM t_d));
SELECT pg_temp.check('copied its dishes', (SELECT COUNT(*) FROM cycle_day_dishes WHERE week_id = 9) = (SELECT COUNT(*) FROM cycle_day_dishes, t_d WHERE week_id = t_d.wk_after));
SELECT pg_temp.check('visible weeks unchanged after add', NOT EXISTS (SELECT 1 FROM t_before_weeks b WHERE cycle_week_for_date(b.monday) <> b.wk));
SELECT admin_update_cycle_week(wk_l, 'Renamed', 'd') FROM t_d;
SELECT pg_temp.check('title edit allowed on a visible week', (SELECT title = 'Renamed' FROM cycle_weeks, t_d WHERE id = t_d.wk_l));
RESET ROLE;

-- An order on or after the first unseen Monday blocks structural change.
INSERT INTO orders (user_id, target_delivery_date, status) SELECT 'cccccccc-0000-0000-0000-000000000001', f + 1, 'paid_scheduled' FROM t_d;
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('orders from first unseen Monday block changes', 'SELECT admin_set_cycle_week(3)', 'already have orders');
RESET ROLE;
DELETE FROM orders;

-- ===== Checkout (Monday L is visible and open) =====
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('chef dish priced from its row (2 x large R120 + add-on R15 = 270 (price set in test))',
  (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', t_d.l,
     'items', jsonb_build_array(jsonb_build_object('menuItemId', t_ids.l_main, 'quantity', 2, 'size', 'large', 'addOns', '["Extra Rice"]'::jsonb))))))->>'amount')::NUMERIC = 270
   FROM t_d, t_ids));
RESET ROLE;
SELECT pg_temp.check('order line names the dish and links cycle_dish_id',
  EXISTS (SELECT 1 FROM order_items, t_ids WHERE cycle_dish_id = t_ids.l_main_dish AND menu_item_id IS NULL AND unit_price = 135));
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('chef dish on the wrong day', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1}]}]}')$q$, t_d.l, t_ids.l_tue_veg) FROM t_d, t_ids), 'not served');
SELECT pg_temp.fails('no large size', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1,"size":"large"}]}]}')$q$, t_d.tue, t_ids.l_tue_veg) FROM t_d, t_ids), 'no large size');
SELECT pg_temp.fails('beyond the customer calendar', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"salad1","quantity":1}]}]}')$q$, t_d.f) FROM t_d), 'too far ahead');
SELECT pg_temp.check('last visible day still orderable', (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', t_d.h, 'items', '[{"menuItemId":"salad1","quantity":1}]'::jsonb)))) ->> 'amount')::NUMERIC = 90 FROM t_d));
SELECT pg_temp.fails('old chef_ ids refused', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"chef_2_Monday_main","quantity":1}]}]}')$q$, t_d.l) FROM t_d), 'old menu');
SELECT pg_temp.fails('forged cyc id', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"cyc_not-a-uuid","quantity":1}]}]}')$q$, t_d.l) FROM t_d), 'not served');
SELECT pg_temp.fails('unknown add-on refused', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1,"addOns":["Free Lobster"]}]}]}')$q$, t_d.tue, t_ids.l_tue_veg) FROM t_d, t_ids), 'unknown add-on');
RESET ROLE;
UPDATE menu_categories SET is_active = FALSE WHERE id = 'cat_chefs_veg';
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('dish in a hidden category refused', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1}]}]}')$q$, t_d.tue, t_ids.l_tue_veg) FROM t_d, t_ids), 'not served');
RESET ROLE;
UPDATE cycle_dishes SET is_available = FALSE WHERE id = (SELECT l_main_dish FROM t_ids);
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('sold-out chef dish refused', (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1}]}]}')$q$, t_d.l, t_ids.l_main) FROM t_d, t_ids), 'not served');
RESET ROLE;

-- ===== The calendar boundary at fixed moments =====
SELECT pg_temp.check('Thu 19 Nov 08:59: calendar ends Fri 4 Dec', customer_order_horizon('2026-11-19 08:59') = '2026-12-04');
SELECT pg_temp.check('Thu 19 Nov 09:00: calendar reaches Mon 7 Dec', customer_order_horizon('2026-11-19 09:00') = '2026-12-07');
SELECT pg_temp.check('holidays skipped: Wed 9 Dec 2026 10:00', customer_order_horizon('2026-12-09 10:00') = '2026-12-29');
