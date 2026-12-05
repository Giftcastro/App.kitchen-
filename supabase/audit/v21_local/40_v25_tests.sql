-- v25 tests: adjustable automatic jobs. LOCAL ONLY. Run via run_local_tests.sh.
-- The two tick tests depend on the clock: they check the right thing for the time they run.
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

INSERT INTO profiles (id, role, email, full_name) VALUES
  ('25000000-0000-0000-0000-00000000000a', 'admin', 'admin@ykc.test', 'Admin'),
  ('25000000-0000-0000-0000-00000000000c', 'chef', 'chef@ykc.test', 'Chef'),
  ('25000000-0000-0000-0000-000000000001', 'user', 'thandi@acme.test', 'Thandi M'),
  ('25000000-0000-0000-0000-000000000002', 'user', 'ahmed@acme.test', 'Ahmed K')
ON CONFLICT (id) DO NOTHING;

-- Setup
SELECT pg_temp.check('three jobs seeded with defaults',
  (SELECT COUNT(*) = 3 FROM automation_jobs)
  AND (SELECT run_at = '09:15' AND enabled FROM automation_jobs WHERE job_key = 'kitchen_manifest')
  AND (SELECT run_at = '07:00' AND NOT enabled FROM automation_jobs WHERE job_key = 'preparing')
  AND (SELECT run_at = '10:00' AND enabled FROM automation_jobs WHERE job_key = 'out_for_delivery'));
SELECT pg_temp.check('old fixed cron jobs removed, tick scheduled every 5 minutes',
  NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname IN ('morning-kitchen-manifest', 'ten-am-dispatch'))
  AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'automation-tick' AND schedule = '*/5 * * * *'));

-- Who may change what
SET ROLE authenticated;
SELECT set_config('test.uid', '25000000-0000-0000-0000-000000000001', false);
SELECT pg_temp.fails('customer cannot change a job',
  $s$SELECT admin_set_automation_job('out_for_delivery', FALSE, '10:00')$s$, 'administrator');
SELECT pg_temp.check('customer cannot read the jobs', (SELECT COUNT(*) = 0 FROM automation_jobs));
SELECT pg_temp.fails('customer cannot write the table', $s$UPDATE automation_jobs SET enabled = FALSE$s$, 'permission denied');
SELECT set_config('test.uid', '25000000-0000-0000-0000-00000000000c', false);
SELECT pg_temp.check('chef can read the jobs', (SELECT COUNT(*) = 3 FROM automation_jobs));
SELECT pg_temp.fails('chef cannot change a job',
  $s$SELECT admin_set_automation_job('out_for_delivery', FALSE, '10:00')$s$, 'administrator');
SELECT pg_temp.fails('chef cannot run the tick', $s$SELECT run_automation_jobs()$s$, 'permission denied');
SELECT pg_temp.fails('chef cannot mark orders preparing directly',
  $s$SELECT mark_orders_preparing(CURRENT_DATE)$s$, 'permission denied');

SELECT set_config('test.uid', '25000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.fails('manifest before the 09:00 cutoff refused',
  $s$SELECT admin_set_automation_job('kitchen_manifest', TRUE, '01:00')$s$, 'automation_jobs_window');
SELECT pg_temp.fails('out for delivery after 12:00 refused',
  $s$SELECT admin_set_automation_job('out_for_delivery', TRUE, '12:30')$s$, 'automation_jobs_window');
SELECT pg_temp.fails('time off the 5-minute grid refused',
  $s$SELECT admin_set_automation_job('out_for_delivery', TRUE, '10:07')$s$, 'five_minute_grid');
SELECT pg_temp.fails('unknown job refused', $s$SELECT admin_set_automation_job('nope', TRUE, '10:00')$s$, 'Unknown job');
SELECT pg_temp.fails('preparing after out for delivery refused',
  $s$SELECT admin_set_automation_job('preparing', TRUE, '10:30')$s$, 'must be earlier');
SELECT pg_temp.check('admin switches preparing on at 08:00',
  (SELECT enabled AND run_at = '08:00' AND updated_by = '25000000-0000-0000-0000-00000000000a'
   FROM admin_set_automation_job('preparing', TRUE, '08:00')));
SELECT pg_temp.fails('out for delivery before preparing refused',
  $s$SELECT admin_set_automation_job('out_for_delivery', TRUE, '07:30')$s$, 'must be earlier');
SELECT pg_temp.check('admin moves out for delivery to 11:00',
  (SELECT run_at = '11:00' FROM admin_set_automation_job('out_for_delivery', TRUE, '11:00')));
SELECT pg_temp.check('admin switches out for delivery off',
  (SELECT NOT enabled FROM admin_set_automation_job('out_for_delivery', FALSE, '11:00')));
SELECT pg_temp.check('a switched-off job may be saved before preparing',
  (SELECT NOT enabled AND run_at = '06:00' FROM admin_set_automation_job('out_for_delivery', FALSE, '06:00')));
RESET ROLE;

-- A time already passed today starts tomorrow (saving never fires a job).
UPDATE automation_jobs SET last_run_on = NULL, last_result = NULL WHERE job_key = 'kitchen_manifest';
SET ROLE authenticated;
SELECT set_config('test.uid', '25000000-0000-0000-0000-00000000000a', false);
SELECT pg_temp.check('saved time already passed starts tomorrow',
  CASE WHEN (NOW() AT TIME ZONE 'Africa/Johannesburg')::TIME >= '09:15'
    THEN (SELECT last_run_on = (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE AND last_result = 'starts tomorrow'
          FROM admin_set_automation_job('kitchen_manifest', TRUE, '09:15'))
    ELSE (SELECT last_run_on IS NULL FROM admin_set_automation_job('kitchen_manifest', TRUE, '09:15')) END);
RESET ROLE;

-- Preparing: moves only today's paid orders and messages each customer once.
DELETE FROM order_items;  -- earlier test files leave order lines behind
DELETE FROM orders;
DELETE FROM broadcast_messages;
INSERT INTO orders (order_number, user_id, target_delivery_date, status, stage) VALUES
  ('T1', '25000000-0000-0000-0000-000000000001', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE, 'paid_scheduled', 1),
  ('T2', '25000000-0000-0000-0000-000000000001', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE, 'paid_scheduled', 1),
  ('T3', '25000000-0000-0000-0000-000000000002', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE, 'pending_payment', 0),
  ('T4', '25000000-0000-0000-0000-000000000002', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE + 1, 'paid_scheduled', 1);
SELECT pg_temp.check('preparing moves both of today''s paid orders',
  mark_orders_preparing((NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE) = 2);
SELECT pg_temp.check('unpaid and future orders untouched',
  (SELECT status = 'pending_payment' FROM orders WHERE order_number = 'T3')
  AND (SELECT status = 'paid_scheduled' FROM orders WHERE order_number = 'T4'));
SELECT pg_temp.check('one preparing message per customer',
  (SELECT COUNT(*) = 1 FROM broadcast_messages
   WHERE title = 'Your lunch is being prepared' AND target_audience LIKE '%thandi@acme.test%'));
SELECT pg_temp.check('running preparing again changes nothing',
  mark_orders_preparing((NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE) = 0
  AND (SELECT COUNT(*) = 1 FROM broadcast_messages));

-- The tick: only due, switched-on jobs, once a day.
UPDATE automation_jobs SET enabled = FALSE, last_run_on = NULL, last_result = NULL;
UPDATE automation_jobs SET enabled = TRUE, run_at = '09:15' WHERE job_key = 'kitchen_manifest';
DELETE FROM net.calls;
SELECT run_automation_jobs();
SELECT run_automation_jobs();
SELECT pg_temp.check('tick: manifest called at most once a day, only on a weekday after its time',
  CASE WHEN EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'Africa/Johannesburg')) <= 5
        AND (NOW() AT TIME ZONE 'Africa/Johannesburg')::TIME >= '09:15'
    THEN (SELECT COUNT(*) = 1 FROM net.calls WHERE url LIKE '%daily-kitchen-manifest')
    ELSE (SELECT COUNT(*) = 0 FROM net.calls) END);
SELECT pg_temp.fails('v26: manifest before 09:15 refused',
  $s$UPDATE automation_jobs SET run_at = '09:10' WHERE job_key = 'kitchen_manifest'$s$, 'automation_jobs_window');
SELECT pg_temp.check('v26: out for delivery message promises no time',
  (SELECT prosrc LIKE '%on their way to your drop-off point%' AND prosrc NOT LIKE '%12:00%'
   FROM pg_proc WHERE proname = 'dispatch_orders_for_delivery'));
SELECT pg_temp.check('tick: switched-off jobs never run',
  (SELECT bool_and(last_run_on IS NULL) FROM automation_jobs WHERE job_key <> 'kitchen_manifest'));
