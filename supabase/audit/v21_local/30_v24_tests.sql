-- v24 tests: options, discount messages, moving a customer. LOCAL ONLY. Run via run_local_tests.sh.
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

DELETE FROM payment_intents;
-- A sandwich with a required Bread group (one choice) and an optional Extras group (up to 2).
INSERT INTO menu_items (id, category_id, name, price_regular) VALUES ('sandwich1', 'cat_salad', 'Club Sandwich', 80);
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
INSERT INTO option_groups (id, name, min_choices, max_choices) VALUES
  ('a0000000-0000-0000-0000-000000000001', '  Bread  ', 1, 1),
  ('a0000000-0000-0000-0000-000000000002', 'Extras', 0, 2);
INSERT INTO option_choices (id, group_id, name, price_delta, display_order) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'White', 0, 1),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Brown', 0, 2),
  ('c0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Gluten-free', 12, 3),
  ('c0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', 'Cheese', 10, 1),
  ('c0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000002', 'Avo', 15, 2),
  ('c0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000002', 'Egg', 8, 3);
SELECT pg_temp.check('admin creates groups; names tidied', (SELECT name = 'Bread' FROM option_groups WHERE id = 'a0000000-0000-0000-0000-000000000001'));
SELECT pg_temp.check('admin attaches groups to a dish, in order',
  admin_set_dish_option_groups('sandwich1', NULL, ARRAY['a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002']::UUID[]) = 2);
SELECT pg_temp.fails('duplicate group name refused', $q$INSERT INTO option_groups (name) VALUES ('bread')$q$, 'duplicate key');
SELECT pg_temp.fails('min above max refused', $q$INSERT INTO option_groups (name, min_choices, max_choices) VALUES ('X', 3, 2)$q$, 'option_groups_counts');
SELECT pg_temp.fails('negative extra price refused', $q$INSERT INTO option_choices (group_id, name, price_delta) VALUES ('a0000000-0000-0000-0000-000000000002', 'Free money', -5)$q$, 'option_choices_price');
SELECT pg_temp.fails('both dish kinds at once refused', $q$SELECT admin_set_dish_option_groups('sandwich1', gen_random_uuid(), ARRAY[]::UUID[])$q$, 'either a menu item');
RESET ROLE;

-- Customers and kitchen staff read options but cannot change them.
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('customer reads options', (SELECT COUNT(*) = 6 FROM option_choices));
SELECT pg_temp.fails('customer cannot add a choice', $q$INSERT INTO option_choices (group_id, name) VALUES ('a0000000-0000-0000-0000-000000000001', 'Hack')$q$, 'row-level security');
DO $t$ DECLARE n INT; BEGIN UPDATE option_choices SET price_delta = 0; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('customer cannot change an extra price (0 rows)', n = 0); END $t$;
SELECT pg_temp.fails('customer cannot attach groups', $q$SELECT admin_set_dish_option_groups('sandwich1', NULL, ARRAY[]::UUID[])$q$, 'only admins');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('kitchen staff read options', (SELECT COUNT(*) = 2 FROM option_groups));
SELECT pg_temp.fails('kitchen staff cannot add a group', $q$INSERT INTO option_groups (name) VALUES ('Chef hack')$q$, 'row-level security');
SELECT pg_temp.fails('kitchen staff cannot attach groups', $q$SELECT admin_set_dish_option_groups('sandwich1', NULL, ARRAY[]::UUID[])$q$, 'only admins');
RESET ROLE;

-- ===== Checkout with options (TestCo customer: no discounts, free delivery) =====
CREATE OR REPLACE FUNCTION pg_temp.sandwich(opts JSONB) RETURNS TEXT LANGUAGE sql AS $$
  SELECT format('SELECT create_checkout(%L::jsonb)', jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(
    jsonb_build_object('date', (SELECT h FROM public.t23), 'items', jsonb_build_array(
      jsonb_build_object('menuItemId', 'sandwich1', 'quantity', 2, 'options', opts))))))
$$;
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('required bread missing', pg_temp.sandwich('[]'), 'choose bread for club sandwich');
SELECT pg_temp.fails('two breads refused', pg_temp.sandwich('["c0000000-0000-0000-0000-000000000001","c0000000-0000-0000-0000-000000000002"]'), 'too many bread');
SELECT pg_temp.fails('three extras refused', pg_temp.sandwich('["c0000000-0000-0000-0000-000000000001","c0000000-0000-0000-0000-000000000004","c0000000-0000-0000-0000-000000000005","c0000000-0000-0000-0000-000000000006"]'), 'too many extras');
SELECT pg_temp.fails('same choice twice refused', pg_temp.sandwich('["c0000000-0000-0000-0000-000000000001","c0000000-0000-0000-0000-000000000001"]'), 'invalid options');
SELECT pg_temp.fails('a choice from another dish refused', (SELECT pg_temp.sandwich(jsonb_build_array(gen_random_uuid()::TEXT))), 'no longer available');
SELECT pg_temp.fails('options on a dish without options refused',
  format('SELECT create_checkout(%L::jsonb)', jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', (SELECT h FROM t23),
    'items', '[{"menuItemId":"salad1","quantity":1,"options":["c0000000-0000-0000-0000-000000000001"]}]'::jsonb)))), 'no longer available');
SELECT pg_temp.check('gluten-free bread + cheese: 2 x (80 + 12 + 10) = R204',
  (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', (SELECT h FROM t23),
    'items', '[{"menuItemId":"sandwich1","quantity":2,"options":["c0000000-0000-0000-0000-000000000004","c0000000-0000-0000-0000-000000000003"]}]'::jsonb)))) ->> 'amount')::NUMERIC = 204));
RESET ROLE;
SELECT pg_temp.check('order line keeps the choices, in group order, with prices',
  (SELECT unit_price = 102 AND selected_options = '[
     {"groupId":"a0000000-0000-0000-0000-000000000001","group":"Bread","choiceId":"c0000000-0000-0000-0000-000000000003","choice":"Gluten-free","price":12.00},
     {"groupId":"a0000000-0000-0000-0000-000000000002","group":"Extras","choiceId":"c0000000-0000-0000-0000-000000000004","choice":"Cheese","price":10.00}]'::jsonb
   FROM order_items WHERE menu_item_id = 'sandwich1' ORDER BY id LIMIT 1));
SELECT pg_temp.check('a dish without options still orders as before, with no options stored',
  (SELECT bool_and(selected_options = '[]'::jsonb) FROM order_items WHERE menu_item_id = 'salad1'));

-- Sold-out choice and switched-off group.
UPDATE option_choices SET is_available = FALSE WHERE id = 'c0000000-0000-0000-0000-000000000002';
DELETE FROM payment_intents;
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('sold-out choice refused', pg_temp.sandwich('["c0000000-0000-0000-0000-000000000002"]'), 'no longer available');
RESET ROLE;
UPDATE option_groups SET is_active = FALSE WHERE id = 'a0000000-0000-0000-0000-000000000001';
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('switched-off required group no longer asked: plain sandwich R160',
  (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', (SELECT h FROM t23),
    'items', '[{"menuItemId":"sandwich1","quantity":2}]'::jsonb)))) ->> 'amount')::NUMERIC = 160));
SELECT pg_temp.fails('choice of a switched-off group refused', pg_temp.sandwich('["c0000000-0000-0000-0000-000000000001"]'), 'no longer available');
RESET ROLE;
UPDATE option_groups SET is_active = TRUE;

-- Chef's Choice dishes take options too (the v21 tests hid this category at the end).
UPDATE menu_categories SET is_active = TRUE WHERE id = 'cat_chefs_veg';
DELETE FROM payment_intents;
SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('options attach to a Chef''s Choice dish',
  admin_set_dish_option_groups(NULL, (SELECT dish_id FROM cycle_day_dishes WHERE id::TEXT = SUBSTR((SELECT l_tue_veg FROM t_ids), 5)), ARRAY['a0000000-0000-0000-0000-000000000001']::UUID[]) = 1);
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('Chef''s Choice dish: bread required',
  (SELECT format($q$SELECT create_checkout('{"floor":"F1","dates":[{"date":"%s","items":[{"menuItemId":"%s","quantity":1}]}]}')$q$, t_d.tue, t_ids.l_tue_veg) FROM t_d, t_ids), 'choose bread');
SELECT pg_temp.check('Chef''s Choice dish with white bread is accepted',
  (SELECT (create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(jsonb_build_object('date', t_d.tue,
    'items', jsonb_build_array(jsonb_build_object('menuItemId', t_ids.l_tue_veg, 'quantity', 1, 'options', '["c0000000-0000-0000-0000-000000000001"]'::jsonb)))))) ->> 'amount')::NUMERIC > 0
   FROM t_d, t_ids));
RESET ROLE;

-- ===== Messages about discounts =====
DELETE FROM broadcast_messages;
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
INSERT INTO personal_discounts (user_id, discount_type, discount_value) VALUES ('ffffffff-0000-0000-0000-000000000001', 'percentage', 7.5);
UPDATE personal_discounts SET note = 'Only the note' WHERE user_id = 'ffffffff-0000-0000-0000-000000000001';
UPDATE personal_discounts SET discount_type = 'fixed_zar', discount_value = 12.5 WHERE user_id = 'ffffffff-0000-0000-0000-000000000001';
DELETE FROM personal_discounts WHERE user_id = 'ffffffff-0000-0000-0000-000000000001';
UPDATE companies SET discount_value = 15, meal_subsidy_amount = 25 WHERE id = '22222222-2222-2222-2222-222222222222';
UPDATE companies SET billing_email = 'x@y.z' WHERE id = '22222222-2222-2222-2222-222222222222';
RESET ROLE;
SELECT pg_temp.check('personal discount given: the person is told (7.5%)',
  (SELECT COUNT(*) = 1 FROM broadcast_messages WHERE title = 'You have a personal meal discount'
     AND target_audience = 'User: Customer (f@x)' AND message LIKE 'You now get an extra 7.5% off%'));
SELECT pg_temp.check('a note-only change sends nothing; a value change does (R12.50)',
  (SELECT COUNT(*) = 1 FROM broadcast_messages WHERE title = 'Your personal meal discount has changed' AND message LIKE '%extra R12.50 off%'));
SELECT pg_temp.check('personal discount removed: the person is told',
  (SELECT COUNT(*) = 1 FROM broadcast_messages WHERE title = 'Your personal meal discount has ended'));
SELECT pg_temp.check('company discount and subsidy changed: the company is told',
  (SELECT COUNT(*) = 1 FROM broadcast_messages WHERE target_audience = 'DiscountCo'
     AND message = 'DiscountCo now has 15% off the meals in each order and a meal subsidy of R25 towards the meals in each order. It applies automatically to new orders at checkout; orders already paid keep their price.'
     AND recipient_count = 2));
SELECT pg_temp.check('other company edits send nothing', (SELECT COUNT(*) = 4 FROM broadcast_messages));

-- ===== Moving a customer =====
INSERT INTO delivery_locations (id, company_id, location_name, building_name) VALUES
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Tower B', 'Tower B Building');
INSERT INTO dropoff_floors (location_id, floor_label, is_default) VALUES ('b0000000-0000-0000-0000-000000000001', 'Floor 4 Pantry', TRUE);
DELETE FROM broadcast_messages;
-- One of the customer's orders is paid and still to be delivered.
UPDATE orders SET status = 'paid_scheduled' WHERE user_id = 'cccccccc-0000-0000-0000-000000000001' AND target_delivery_date >= CURRENT_DATE;
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('a customer cannot move themselves', $q$SELECT admin_move_customer('cccccccc-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b0000000-0000-0000-0000-000000000001')$q$, 'only admins');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('kitchen staff cannot move a customer', $q$SELECT admin_move_customer('cccccccc-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b0000000-0000-0000-0000-000000000001')$q$, 'only admins');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('a site of another company refused',
  $q$SELECT admin_move_customer('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'b0000000-0000-0000-0000-000000000001')$q$, 'delivery sites');
SELECT pg_temp.fails('staff accounts are not moved', $q$SELECT admin_move_customer('dddddddd-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b0000000-0000-0000-0000-000000000001')$q$, 'only customers');
SELECT pg_temp.check('admin moves a customer: company, site, building and default drop-off set',
  (SELECT (r ->> 'companyName') = 'DiscountCo' AND (r ->> 'deliveryFloor') = 'Floor 4 Pantry' AND (r ->> 'ordersStillBooked')::INT > 0
   FROM (SELECT admin_move_customer('cccccccc-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b0000000-0000-0000-0000-000000000001') AS r) x));
SELECT pg_temp.fails('moving to where they already are refused', $q$SELECT admin_move_customer('cccccccc-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b0000000-0000-0000-0000-000000000001')$q$, 'already at');
RESET ROLE;
SELECT pg_temp.check('profile now points at the new company and site',
  (SELECT company_id = '22222222-2222-2222-2222-222222222222' AND delivery_location_id = 'b0000000-0000-0000-0000-000000000001'
          AND location_name = 'Tower B' AND building_name = 'Tower B Building' AND delivery_floor = 'Floor 4 Pantry'
   FROM profiles WHERE id = 'cccccccc-0000-0000-0000-000000000001'));
SELECT pg_temp.check('earlier orders untouched (still the old company)',
  (SELECT bool_and(company_id = '11111111-1111-1111-1111-111111111111') FROM orders WHERE user_id = 'cccccccc-0000-0000-0000-000000000001'));
SELECT pg_temp.check('the customer is told, including that booked orders stay as booked',
  (SELECT COUNT(*) = 1 FROM broadcast_messages WHERE target_audience = 'User: Customer (c@x)'
     AND title = 'Your company has been updated' AND message LIKE '%DiscountCo, delivering to Tower B%delivered as booked%'));
DELETE FROM payment_intents;
SET ROLE authenticated; SELECT set_config('test.uid', 'cccccccc-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('after the move, checkout uses the new company (15% + R25 subsidy on R90: pays R51.50)',
  (SELECT (create_checkout(jsonb_build_object('floor', 'Floor 4 Pantry', 'dates', jsonb_build_array(jsonb_build_object('date', (SELECT h FROM t23),
    'items', '[{"menuItemId":"salad1","quantity":1}]'::jsonb)))) ->> 'amount')::NUMERIC = 51.50));
RESET ROLE;
SELECT pg_temp.check('new order is for the new company and drop-off',
  (SELECT company_id = '22222222-2222-2222-2222-222222222222' AND delivery_floor = 'Floor 4 Pantry'
   FROM orders WHERE user_id = 'cccccccc-0000-0000-0000-000000000001' ORDER BY created_at DESC LIMIT 1));
SELECT pg_temp.check('v24 recorded once', (SELECT COUNT(*) = 1 FROM applied_migrations WHERE version = 'v24_options_notifications_moves'));

-- ===== Staff stay at Your Kitchen Co =====
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('an admin cannot point their own account at a client company',
  $q$UPDATE profiles SET company_id = '22222222-2222-2222-2222-222222222222' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001'$q$, 'stay at your kitchen co');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('kitchen staff cannot either',
  $q$UPDATE profiles SET location_name = 'Tower B' WHERE id = 'dddddddd-0000-0000-0000-000000000001'$q$, 'stay at your kitchen co');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
DO $t$ BEGIN UPDATE profiles SET full_name = 'Admin Person' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
  PERFORM pg_temp.check('an admin can still edit the rest of their own profile', TRUE);
EXCEPTION WHEN OTHERS THEN PERFORM pg_temp.check('an admin can still edit the rest of their own profile (' || SQLERRM || ')', FALSE); END $t$;
RESET ROLE;
