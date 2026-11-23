-- YKC V26: two adjustments agreed after v25 (23 Nov 2026).
-- Requires v25. Safe to run more than once. Run the whole file at once, as postgres.
--
-- 1. The kitchen manifest can be set no earlier than 09:15 (v25 allowed 09:05). The 15
--    minutes after the 09:00 cutoff let payments started before it be confirmed by
--    PayFast, so those orders are on the production sheet. A time already saved before
--    09:15 is moved to 09:15.
-- 2. The "Out for delivery" message no longer promises arrival at 12:00. Deliveries can
--    run late (traffic and so on), and admins did not want a fixed time in writing.
--    It now reads: "Your meals for Thursday, 26 Nov are on their way to your drop-off point."
--    Messages already sent are not changed.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.applied_migrations WHERE version = 'v25_adjustable_jobs') THEN
    RAISE EXCEPTION 'Run migration_v25_adjustable_jobs.sql before this file';
  END IF;
END$$;

-- 1. Manifest window from 09:15.
UPDATE public.automation_jobs
SET run_at = TIME '09:15', updated_at = NOW()
WHERE job_key = 'kitchen_manifest' AND run_at < TIME '09:15';

ALTER TABLE public.automation_jobs DROP CONSTRAINT IF EXISTS automation_jobs_window;
ALTER TABLE public.automation_jobs ADD CONSTRAINT automation_jobs_window CHECK (
  (job_key = 'kitchen_manifest' AND run_at BETWEEN TIME '09:15' AND TIME '23:55') OR
  (job_key = 'preparing'        AND run_at BETWEEN TIME '05:00' AND TIME '11:55') OR
  (job_key = 'out_for_delivery' AND run_at BETWEEN TIME '06:00' AND TIME '12:00')
);

-- 2. Out for delivery: same behaviour as v18, without a promised arrival time.
CREATE OR REPLACE FUNCTION public.dispatch_orders_for_delivery(p_order_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  WITH moved AS (
    UPDATE public.orders
    SET status = 'out_for_delivery', stage = 3, updated_at = NOW()
    WHERE id = ANY(p_order_ids) AND status IN ('paid_scheduled', 'kitchen_prepping')
    RETURNING user_id, target_delivery_date
  ), recipients AS (
    SELECT DISTINCT m.target_delivery_date, p.full_name, LOWER(p.email) AS email
    FROM moved m JOIN public.profiles p ON p.id = m.user_id
    WHERE p.email IS NOT NULL
  ), sent AS (
    INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count, delivery_date)
    SELECT
      'Your lunch is on its way',
      'Your meals for ' || TO_CHAR(r.target_delivery_date, 'FMDay, FMDD Mon')
        || ' are on their way to your drop-off point.',
      'User: ' || COALESCE(NULLIF(TRIM(r.full_name), ''), 'Customer') || ' (' || r.email || ')',
      TRUE,
      1,
      r.target_delivery_date
    FROM recipients r
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_count FROM moved;

  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.dispatch_orders_for_delivery(UUID[]) FROM PUBLIC, anon, authenticated;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v26_job_window_and_dispatch_message',
        'Kitchen manifest no earlier than 09:15; Out for delivery message without a fixed 12:00 arrival')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- After COMMIT, check (expect 09:15 or later, and the new wording in the function):
-- SELECT job_key, enabled, run_at FROM public.automation_jobs ORDER BY run_at;
-- SELECT prosrc LIKE '%on their way to your drop-off point%' FROM pg_proc WHERE proname = 'dispatch_orders_for_delivery';
