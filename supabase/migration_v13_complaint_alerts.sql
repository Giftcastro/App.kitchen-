-- YKC V13: every new complaint is emailed to the Help and support address in
-- Settings (iwantykc@csggroup.co.za on 10 Nov 2026).
-- Run after migration_v12 and after deploying the complaint-alert function.
-- Uses pg_net and the manifest_cron_secret key created by schedule_operations.sql.
-- Safe to run more than once. Run the whole file at once.

BEGIN;

-- 1. Whether the team has been emailed about each complaint.
ALTER TABLE public.customer_complaints
  ADD COLUMN IF NOT EXISTS alert_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS alert_status TEXT,
  ADD COLUMN IF NOT EXISTS alert_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS alert_claimed_at TIMESTAMPTZ;

-- 2. A customer cannot mark their own complaint as already emailed.
CREATE OR REPLACE FUNCTION public.reset_complaint_alert_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.alert_sent_at := NULL;
  NEW.alert_status := NULL;
  NEW.alert_attempts := 0;
  NEW.alert_claimed_at := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS complaints_reset_alert ON public.customer_complaints;
CREATE TRIGGER complaints_reset_alert
  BEFORE INSERT ON public.customer_complaints
  FOR EACH ROW EXECUTE FUNCTION public.reset_complaint_alert_fields();

-- 3. Asks the complaint-alert function to send. The call is queued and runs after
--    the complaint is saved, so a mail problem never stops a customer reporting.
CREATE OR REPLACE FUNCTION public.request_complaint_alerts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_secret TEXT;
BEGIN
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'manifest_cron_secret';
  IF v_secret IS NOT NULL THEN
    PERFORM net.http_post(
      url := 'https://hazlxumtnlgdvuyluxfp.supabase.co/functions/v1/complaint-alert',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body := '{}'::jsonb
    );
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.request_complaint_alerts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS complaints_email_team ON public.customer_complaints;
CREATE TRIGGER complaints_email_team
  AFTER INSERT ON public.customer_complaints
  FOR EACH STATEMENT EXECUTE FUNCTION public.request_complaint_alerts();

-- 4. Hands the function the complaints still to email, with what the team needs.
--    A complaint is held for 10 minutes while being sent, so two runs never send
--    it twice. Only real send failures count as attempts: after 5, or 7 days, it
--    stops retrying and shows as not sent in Reports, Issues. While SMTP is not
--    set up nothing is counted, so earlier complaints are sent once it is.
CREATE OR REPLACE FUNCTION public.claim_complaint_alerts()
RETURNS TABLE (
  id UUID,
  attempts INTEGER,
  ticket_ref TEXT,
  category TEXT,
  body TEXT,
  created_at TIMESTAMPTZ,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  company_name TEXT,
  order_number TEXT,
  delivery_date DATE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT c.id FROM public.customer_complaints c
    WHERE c.alert_sent_at IS NULL
      AND c.alert_attempts < 5
      AND c.created_at > NOW() - INTERVAL '7 days'
      AND (c.alert_claimed_at IS NULL OR c.alert_claimed_at < NOW() - INTERVAL '10 minutes')
    ORDER BY c.created_at
    LIMIT 20
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.customer_complaints c
    SET alert_claimed_at = NOW()
    FROM due WHERE c.id = due.id
    RETURNING c.*
  )
  SELECT cl.id, cl.alert_attempts, cl.ticket_ref, cl.category, cl.body, cl.created_at,
         p.full_name, p.email, p.phone_number, co.name, o.order_number, o.target_delivery_date
  FROM claimed cl
  LEFT JOIN public.profiles p ON p.id = cl.user_id
  LEFT JOIN public.companies co ON co.id = p.company_id
  LEFT JOIN public.orders o ON o.id = cl.order_id
  ORDER BY cl.created_at;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_complaint_alerts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_complaint_alerts() TO service_role;

-- 5. Every 15 minutes, retries complaints that could not be emailed, for example
--    those lodged before SMTP was set up.
SELECT cron.unschedule('complaint-alert-retry')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'complaint-alert-retry');

SELECT cron.schedule(
  'complaint-alert-retry',
  '*/15 * * * *',
  $job$
  SELECT net.http_post(
    url := 'https://hazlxumtnlgdvuyluxfp.supabase.co/functions/v1/complaint-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'manifest_cron_secret')
    ),
    body := '{}'::jsonb
  )
  WHERE EXISTS (
    SELECT 1 FROM public.customer_complaints
    WHERE alert_sent_at IS NULL AND alert_attempts < 5 AND created_at > NOW() - INTERVAL '7 days'
  );
  $job$
);

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v13_complaint_alerts', 'Email each new complaint to the Help and support address')
ON CONFLICT (version) DO NOTHING;

COMMIT;
