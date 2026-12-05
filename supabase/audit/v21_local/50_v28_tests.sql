-- v28 tests: fully covered checkouts, saved carts, order status log. LOCAL ONLY.
-- Run via run_local_tests.sh, after 40_v25_tests.sql (uses public.t23 from 20_v23_tests.sql).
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

-- Greek Salad is R 90. CoveredCo takes R 200 off each day (meals never below R 0), free delivery.
-- NearlyCo takes R 88 off: R 2 to pay, below PayFast's minimum.
INSERT INTO auth.users VALUES ('28000000-0000-0000-0000-000000000001'), ('28000000-0000-0000-0000-000000000002'),
  ('28000000-0000-0000-0000-000000000003');
INSERT INTO companies (id, name, delivery_fee_mode, discount_type, discount_value, meal_subsidy_amount) VALUES
  ('28280000-0000-0000-0000-000000000001', 'CoveredCo', 'free', 'fixed_zar', 200, 0),
  ('28280000-0000-0000-0000-000000000002', 'NearlyCo', 'free', 'fixed_zar', 88, 0),
  ('28280000-0000-0000-0000-000000000003', 'HalfCo', 'free', 'fixed_zar', 90, 0);
INSERT INTO delivery_locations (company_id, location_name) VALUES
  ('28280000-0000-0000-0000-000000000001', 'F1'), ('28280000-0000-0000-0000-000000000002', 'F1'),
  ('28280000-0000-0000-0000-000000000003', 'F1');
INSERT INTO profiles (id, role, company_id, email, full_name) VALUES
  ('28000000-0000-0000-0000-000000000001', 'user', '28280000-0000-0000-0000-000000000001', 'covered@x', 'Covered Person'),
  ('28000000-0000-0000-0000-000000000002', 'user', '28280000-0000-0000-0000-000000000002', 'nearly@x', 'Nearly Person'),
  ('28000000-0000-0000-0000-000000000003', 'user', '28280000-0000-0000-0000-000000000003', 'half@x', 'Half Person');

-- Two open weekdays: the last day customers can order, and the weekday before it.
CREATE TABLE public.t28 AS
SELECT h AS d1, (SELECT MAX(d)::DATE FROM generate_series(h - 7, h - 1, '1 day') d
                 WHERE EXTRACT(ISODOW FROM d) < 6 AND d::DATE NOT IN (SELECT holiday_date FROM public_holidays)) AS d2
FROM public.t23;
GRANT SELECT ON public.t28 TO authenticated;
CREATE OR REPLACE FUNCTION pg_temp.day(d DATE, qty INT) RETURNS JSONB LANGUAGE sql AS $$
  SELECT jsonb_build_object('date', d, 'items', jsonb_build_array(jsonb_build_object('menuItemId', 'salad1', 'quantity', qty)))
$$;

-- ===== 1. A checkout discounts cover in full =====
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000001', false);
CREATE TEMP TABLE r1 AS SELECT create_checkout(jsonb_build_object('floor', 'F1', 'dates',
  jsonb_build_array(pg_temp.day((SELECT d1 FROM public.t28), 1), pg_temp.day((SELECT d2 FROM public.t28), 2)))) AS r;
SELECT pg_temp.check('R 0 checkout over two days is accepted, marked covered, amount 0',
  (SELECT (r ->> 'covered')::BOOLEAN AND (r ->> 'amount')::NUMERIC = 0 AND jsonb_array_length(r -> 'orderNumbers') = 2 FROM r1));
SELECT pg_temp.check('the customer can see the intent as covered (the app reads it)',
  (SELECT status = 'covered' AND amount = 0 FROM payment_intents WHERE id = (SELECT (r ->> 'intentId')::UUID FROM r1)));
RESET ROLE;
SELECT pg_temp.check('both orders confirmed: paid_scheduled, Company benefits, COVERED- reference, R 0',
  (SELECT COUNT(*) = 2 AND bool_and(status = 'paid_scheduled' AND stage = 1 AND payment_method = 'Company benefits'
          AND payment_reference LIKE 'COVERED-%' AND total_amount = 0 AND discount_zar = item_subtotal)
   FROM orders WHERE payment_intent_id = (SELECT (r ->> 'intentId')::UUID FROM r1)));
SELECT pg_temp.check('status log: created pending, then confirmed, both by the customer',
  (SELECT COUNT(*) = 4
          AND COUNT(*) FILTER (WHERE from_status IS NULL AND to_status = 'pending_payment') = 2
          AND COUNT(*) FILTER (WHERE from_status = 'pending_payment' AND to_status = 'paid_scheduled') = 2
          AND bool_and(actor = 'customer' AND changed_by = '28000000-0000-0000-0000-000000000001')
   FROM order_status_log l JOIN orders o ON o.id = l.order_id
   WHERE o.payment_intent_id = (SELECT (r ->> 'intentId')::UUID FROM r1)));

-- ===== 2. Still refused: a total from R 0.01 to R 4.99 =====
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000002', false);
SELECT pg_temp.fails('R 2 total still below the payment minimum',
  $q$SELECT create_checkout(jsonb_build_object('floor', 'F1', 'dates', jsonb_build_array(pg_temp.day((SELECT d1 FROM public.t28), 1))))$q$,
  'payment minimum');
RESET ROLE;
SELECT pg_temp.check('the refused checkout left no order behind',
  (SELECT COUNT(*) = 0 FROM orders WHERE user_id = '28000000-0000-0000-0000-000000000002'));

-- ===== 3. A cart with one free day and one paid day goes to PayFast as before =====
-- HalfCo: R 90 off each day. Day 1 one salad (R 0), day 2 two salads (R 90).
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000003', false);
CREATE TEMP TABLE r3 AS SELECT create_checkout(jsonb_build_object('floor', 'F1', 'dates',
  jsonb_build_array(pg_temp.day((SELECT d1 FROM public.t28), 1), pg_temp.day((SELECT d2 FROM public.t28), 2)))) AS r;
SELECT pg_temp.check('mixed cart: R 90 to pay through PayFast, not covered',
  (SELECT (r ->> 'amount')::NUMERIC = 90 AND (r ->> 'covered') IS NULL FROM r3));
RESET ROLE;
SELECT pg_temp.check('mixed cart: both orders wait for payment, the intent is pending',
  (SELECT COUNT(*) = 2 AND bool_and(status = 'pending_payment') FROM orders
   WHERE payment_intent_id = (SELECT (r ->> 'intentId')::UUID FROM r3))
  AND (SELECT status = 'pending' FROM payment_intents WHERE id = (SELECT (r ->> 'intentId')::UUID FROM r3)));

-- ===== 4. The guard's new exception cannot be used by a customer =====
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000003', false);
SELECT pg_temp.fails('customer cannot confirm their own R 0 day of an unpaid checkout',
  $q$UPDATE orders SET status = 'paid_scheduled' WHERE user_id = auth.uid() AND total_amount = 0$q$,
  'cannot set order status');
DO $t$ DECLARE n INT; BEGIN
  UPDATE payment_intents SET status = 'covered', amount = 0 WHERE user_id = auth.uid(); GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('customer cannot mark their own intent covered (0 rows)', n = 0);
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check('customer cannot mark their own intent covered (refused)', TRUE);
END $t$;
RESET ROLE; SELECT set_config('test.uid', '', false);  -- RESET ROLE keeps test.uid; clear it to act as the system
-- Even with a covered intent (made here as postgres), only the payment fields may change.
INSERT INTO payment_intents (id, user_id, amount, status)
VALUES ('28990000-0000-0000-0000-000000000001', '28000000-0000-0000-0000-000000000003', 0, 'covered');
INSERT INTO orders (order_number, user_id, target_delivery_date, status, stage, payment_intent_id, total_amount, delivery_floor)
VALUES ('T28-X', '28000000-0000-0000-0000-000000000003', (SELECT d1 FROM public.t28), 'pending_payment', 1,
        '28990000-0000-0000-0000-000000000001', 0, 'F1');
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000003', false);
SELECT pg_temp.fails('covered exception does not let other fields change',
  $q$UPDATE orders SET status = 'paid_scheduled', delivery_floor = 'Penthouse' WHERE order_number = 'T28-X'$q$,
  'cannot change these order fields');
RESET ROLE;

-- ===== 5. Saved carts =====
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000001', false);
INSERT INTO saved_carts (user_id, items, updated_at)
VALUES (auth.uid(), '[{"id":"l1","quantity":1}]', '2099-01-01');
SELECT pg_temp.check('customer saves their cart; the server sets the time, not the device',
  (SELECT jsonb_array_length(items) = 1 AND updated_at < NOW() + INTERVAL '1 minute' FROM saved_carts));
UPDATE saved_carts SET items = '[]' WHERE user_id = auth.uid();
SELECT pg_temp.check('customer empties their own cart', (SELECT items = '[]'::jsonb FROM saved_carts));
SELECT pg_temp.fails('cannot save a cart for someone else',
  $q$INSERT INTO saved_carts (user_id, items) VALUES ('28000000-0000-0000-0000-000000000002', '[]')$q$, 'row-level security');
SELECT pg_temp.fails('more than 100 lines refused',
  $q$UPDATE saved_carts SET items = (SELECT jsonb_agg(g) FROM generate_series(1, 101) g) WHERE user_id = auth.uid()$q$,
  'saved_carts_items_check');
SELECT pg_temp.fails('anything but a list refused',
  $q$UPDATE saved_carts SET items = '{"a":1}' WHERE user_id = auth.uid()$q$, 'saved_carts_items_check');
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000002', false);
SELECT pg_temp.check('another customer cannot see it', (SELECT COUNT(*) = 0 FROM saved_carts));
DO $t$ DECLARE n INT; BEGIN DELETE FROM saved_carts; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('another customer cannot delete it (0 rows)', n = 0); END $t$;
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('kitchen staff cannot see carts', (SELECT COUNT(*) = 0 FROM saved_carts));
RESET ROLE;
UPDATE profiles SET is_suspended = TRUE WHERE id = '28000000-0000-0000-0000-000000000001';
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('a suspended customer cannot read their cart', (SELECT COUNT(*) = 0 FROM saved_carts));
RESET ROLE;
UPDATE profiles SET is_suspended = FALSE WHERE id = '28000000-0000-0000-0000-000000000001';

-- ===== 6. Order status log =====
-- A scheduled job (no signed-in user) and an admin each change an order.
SELECT set_config('test.uid', '', false);
UPDATE orders SET status = 'kitchen_prepping' WHERE order_number = 'T28-X';
SET ROLE authenticated; SELECT set_config('test.uid', 'aaaaaaaa-0000-0000-0000-000000000001', false);
UPDATE orders SET status = 'cancelled' WHERE order_number = 'T28-X';
UPDATE orders SET delivery_floor = 'F2' WHERE order_number = 'T28-X';
SELECT pg_temp.check('admin reads the log: system then admin, and no row for a change that is not a status',
  (SELECT array_agg(actor || ':' || COALESCE(from_status, '-') || '>' || to_status ORDER BY l.id)
          = ARRAY['system:-' || '>pending_payment', 'system:pending_payment>kitchen_prepping', 'admin:kitchen_prepping>cancelled']
   FROM order_status_log l JOIN orders o ON o.id = l.order_id WHERE o.order_number = 'T28-X'));
SELECT pg_temp.fails('admin cannot write the log',
  $q$INSERT INTO order_status_log (order_id, to_status, actor) SELECT id, 'delivered', 'admin' FROM orders LIMIT 1$q$, 'permission denied');
DO $t$ DECLARE n INT; BEGIN
  DELETE FROM order_status_log; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.check('admin cannot delete the log (0 rows)', n = 0);
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check('admin cannot delete the log (refused)', TRUE);
END $t$;
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', 'dddddddd-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('kitchen staff can read the log', (SELECT COUNT(*) > 0 FROM order_status_log));
RESET ROLE;
SET ROLE authenticated; SELECT set_config('test.uid', '28000000-0000-0000-0000-000000000001', false);
SELECT pg_temp.check('customers cannot read the log, not even their own orders', (SELECT COUNT(*) = 0 FROM order_status_log));
RESET ROLE;

-- ===== 7. Running v28 twice changed nothing twice =====
SELECT pg_temp.check('checkout patched once', (SELECT
  (LENGTH(d) - LENGTH(REPLACE(d, 'v28: discounts cover the whole checkout', ''))) / LENGTH('v28: discounts cover the whole checkout') = 1
  FROM pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure) d));
SELECT pg_temp.check('guard patched once', (SELECT
  (LENGTH(d) - LENGTH(REPLACE(d, 'v28: create_checkout confirming', ''))) / LENGTH('v28: create_checkout confirming') = 1
  FROM pg_get_functiondef('public.guard_customer_order_changes()'::regprocedure) d));
SELECT pg_temp.check('one status-log trigger on orders',
  (SELECT COUNT(*) = 1 FROM pg_trigger WHERE tgrelid = 'public.orders'::regclass AND tgname = 'trg_log_order_status'));

DROP TABLE public.t28;
