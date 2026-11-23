-- YKC V25: admins choose when the automatic jobs run, and switch each one on or off.
-- Requires v24 and schedule_operations.sql (the manifest_cron_secret key). Safe to run more
-- than once. Run the whole file at once, as postgres (it changes pg_cron jobs).
--
-- Jobs (weekdays only, times in SAST, on a 5-minute grid):
--   kitchen_manifest  emails the Production Sheet for the delivery date whose ordering has
--                     just closed (09:00, two weekdays ahead) to every chef, the Kitchen and
--                     the dispatch address. 09:05 to 23:55, so no order placed before the
--                     cutoff is ever missing. Default 09:15, on.
--   preparing         NEW. Moves today's paid orders to "Preparing" and tells each customer
--                     once. 05:00 to 11:55. Default 07:00, OFF until an admin switches it on.
--   out_for_delivery  moves today's orders to "Out for delivery" and tells each customer once.
--                     06:00 to 12:00. Default 10:00, on (as before).
-- Preparing must be earlier than Out for delivery when both are on.
--
-- How it runs: one pg_cron job, automation-tick, every 5 minutes calls run_automation_jobs().
-- That runs each switched-on job whose time has come and that has not yet run today. It
-- replaces the fixed 'morning-kitchen-manifest' and 'ten-am-dispatch' cron jobs, which are
-- removed below. A time saved after it has already passed today takes effect tomorrow, so
-- a change never makes a job run twice in a day or at an unexpected moment.
-- Manual actions (Send manifest now, Mark out for delivery) are unchanged.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.applied_migrations WHERE version = 'v24_options_notifications_moves') THEN
    RAISE EXCEPTION 'Run migration_v24_options_notifications_moves.sql before this file';
  END IF;
END$$;

-- ============================================================================
-- 1. The jobs and their settings
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.automation_jobs (
  job_key      TEXT PRIMARY KEY CHECK (job_key IN ('kitchen_manifest', 'preparing', 'out_for_delivery')),
  enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  run_at       TIME NOT NULL,
  last_run_on  DATE,
  last_run_at  TIMESTAMPTZ,
  last_result  TEXT,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT automation_jobs_five_minute_grid
    CHECK (EXTRACT(SECOND FROM run_at) = 0 AND EXTRACT(MINUTE FROM run_at)::INT % 5 = 0),
  CONSTRAINT automation_jobs_window CHECK (
    (job_key = 'kitchen_manifest' AND run_at BETWEEN TIME '09:05' AND TIME '23:55') OR
    (job_key = 'preparing'        AND run_at BETWEEN TIME '05:00' AND TIME '11:55') OR
    (job_key = 'out_for_delivery' AND run_at BETWEEN TIME '06:00' AND TIME '12:00')
  )
);

INSERT INTO public.automation_jobs (job_key, enabled, run_at) VALUES
  ('kitchen_manifest', TRUE,  TIME '09:15'),
  ('preparing',        FALSE, TIME '07:00'),
  ('out_for_delivery', TRUE,  TIME '10:00')
ON CONFLICT (job_key) DO NOTHING;

-- Staff read the settings. Nobody writes the table directly: admins use the function below.
ALTER TABLE public.automation_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.automation_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.automation_jobs TO authenticated;
GRANT ALL ON public.automation_jobs TO service_role;
DROP POLICY IF EXISTS "automation_jobs_read_staff" ON public.automation_jobs;
CREATE POLICY "automation_jobs_read_staff" ON public.automation_jobs FOR SELECT TO authenticated
  USING (public.current_user_is_staff());

-- ============================================================================
-- 2. Preparing: today's paid orders, one message per customer
-- ============================================================================
CREATE OR REPLACE FUNCTION public.mark_orders_preparing(p_date DATE)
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
    SET status = 'kitchen_prepping', stage = 2, updated_at = NOW()
    WHERE target_delivery_date = p_date AND status = 'paid_scheduled'
    RETURNING user_id, target_delivery_date
  ), recipients AS (
    SELECT DISTINCT m.target_delivery_date, p.full_name, LOWER(p.email) AS email
    FROM moved m JOIN public.profiles p ON p.id = m.user_id
    WHERE p.email IS NOT NULL
  ), sent AS (
    INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count, delivery_date)
    SELECT
      'Your lunch is being prepared',
      'Our kitchen is preparing your meals for ' || TO_CHAR(r.target_delivery_date, 'FMDay, FMDD Mon') || '.',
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
REVOKE ALL ON FUNCTION public.mark_orders_preparing(DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_orders_preparing(DATE) TO service_role;

-- ============================================================================
-- 3. The tick: runs whatever is due, each job at most once a day
-- ============================================================================
CREATE OR REPLACE FUNCTION public.run_automation_jobs()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now    TIMESTAMP := NOW() AT TIME ZONE 'Africa/Johannesburg';
  v_today  DATE := v_now::DATE;
  v_job    RECORD;
  v_secret TEXT;
  v_result TEXT;
BEGIN
  IF EXTRACT(ISODOW FROM v_today) > 5 THEN
    RETURN;
  END IF;

  -- Claim every due job first (marking it run today). The row locks make an overlapping
  -- tick wait and then skip it, so no job runs twice. Preparing runs before Out for delivery.
  UPDATE public.automation_jobs
  SET last_run_on = v_today, last_run_at = NOW(), last_result = 'running'
  WHERE enabled
    AND run_at <= v_now::TIME
    AND last_run_on IS DISTINCT FROM v_today;

  FOR v_job IN
    SELECT job_key FROM public.automation_jobs
    WHERE last_run_on = v_today AND last_result = 'running'
    ORDER BY CASE job_key WHEN 'kitchen_manifest' THEN 1 WHEN 'preparing' THEN 2 ELSE 3 END
  LOOP
    BEGIN
      IF v_job.job_key = 'kitchen_manifest' THEN
        SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'manifest_cron_secret';
        IF v_secret IS NULL THEN
          v_result := 'failed: manifest_cron_secret is missing';
        ELSE
          PERFORM net.http_post(
            url := 'https://hazlxumtnlgdvuyluxfp.supabase.co/functions/v1/daily-kitchen-manifest',
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
            body := '{}'::jsonb
          );
          v_result := 'requested: see the manifest result';
        END IF;
      ELSIF v_job.job_key = 'preparing' THEN
        v_result := public.mark_orders_preparing(v_today) || ' orders marked preparing';
      ELSE
        v_result := public.run_morning_dispatch() || ' orders sent out for delivery';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_result := 'failed: ' || LEFT(SQLERRM, 200);
    END;

    UPDATE public.automation_jobs SET last_result = v_result, last_run_at = NOW() WHERE job_key = v_job.job_key;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.run_automation_jobs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_automation_jobs() TO service_role;

-- ============================================================================
-- 4. Admins change a job's time or switch it on and off
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_automation_job(p_job_key TEXT, p_enabled BOOLEAN, p_run_at TIME)
RETURNS public.automation_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now     TIMESTAMP := NOW() AT TIME ZONE 'Africa/Johannesburg';
  v_other   public.automation_jobs;
  v_current public.automation_jobs;
  v_row     public.automation_jobs;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only an administrator can change automatic jobs' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_current FROM public.automation_jobs WHERE job_key = p_job_key FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown job %', p_job_key USING ERRCODE = '22023';
  END IF;

  -- Preparing has to come before Out for delivery when both are on.
  IF p_enabled AND p_job_key IN ('preparing', 'out_for_delivery') THEN
    SELECT * INTO v_other FROM public.automation_jobs
    WHERE job_key = CASE p_job_key WHEN 'preparing' THEN 'out_for_delivery' ELSE 'preparing' END;
    IF v_other.enabled AND (
      (p_job_key = 'preparing' AND p_run_at >= v_other.run_at) OR
      (p_job_key = 'out_for_delivery' AND p_run_at <= v_other.run_at)
    ) THEN
      RAISE EXCEPTION 'Preparing (%) must be earlier than Out for delivery (%).',
        TO_CHAR(CASE p_job_key WHEN 'preparing' THEN p_run_at ELSE v_other.run_at END, 'HH24:MI'),
        TO_CHAR(CASE p_job_key WHEN 'preparing' THEN v_other.run_at ELSE p_run_at END, 'HH24:MI')
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.automation_jobs
  SET enabled = p_enabled,
      run_at = p_run_at,
      -- A time that has already passed today starts tomorrow, so saving never fires a job.
      last_run_on = CASE
        WHEN p_enabled AND p_run_at <= v_now::TIME AND last_run_on IS DISTINCT FROM v_now::DATE
          THEN v_now::DATE ELSE last_run_on END,
      last_result = CASE
        WHEN p_enabled AND p_run_at <= v_now::TIME AND last_run_on IS DISTINCT FROM v_now::DATE
          THEN 'starts tomorrow' ELSE last_result END,
      updated_at = NOW(),
      updated_by = auth.uid()
  WHERE job_key = p_job_key
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_automation_job(TEXT, BOOLEAN, TIME) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_automation_job(TEXT, BOOLEAN, TIME) TO authenticated;

-- ============================================================================
-- 5. Replace the fixed cron jobs with the 5-minute tick
-- ============================================================================
SELECT cron.unschedule('morning-kitchen-manifest')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'morning-kitchen-manifest');
SELECT cron.unschedule('ten-am-dispatch')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ten-am-dispatch');
SELECT cron.unschedule('automation-tick')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'automation-tick');

SELECT cron.schedule('automation-tick', '*/5 * * * *', $job$SELECT public.run_automation_jobs()$job$);

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v25_adjustable_jobs',
        'Admins set the time of, and switch on or off, the kitchen manifest, Preparing and Out for delivery jobs')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- After COMMIT, check: three jobs, and automation-tick in cron with the two old jobs gone.
-- SELECT job_key, enabled, run_at, last_run_on, last_result FROM public.automation_jobs ORDER BY run_at;
-- SELECT jobname, schedule, active FROM cron.job ORDER BY jobname;
