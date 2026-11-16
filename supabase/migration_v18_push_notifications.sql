-- YKC V18: one Kitchen Messages inbox, order links on messages, the 12:00 delivered
-- message, and phone/browser push notifications.
-- Run after migration_v17 and after deploying the push-dispatch function.
-- Uses pg_net and the manifest_cron_secret key created by schedule_operations.sql.
-- Safe to run more than once. Run the whole file at once.

BEGIN;

-- 1. A message can name the delivery date it is about, so tapping it opens that order.
ALTER TABLE public.broadcast_messages
  ADD COLUMN IF NOT EXISTS delivery_date DATE,
  ADD COLUMN IF NOT EXISTS push_claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS push_sent_at TIMESTAMPTZ;

-- Earlier messages: "Active Clients (2026-11-14)" names the date in the audience, and
-- "Your lunch is on its way" names it in the text ("Your meals for Friday, 14 Nov ...").
UPDATE public.broadcast_messages
SET delivery_date = SUBSTRING(target_audience FROM '\((\d{4}-\d{2}-\d{2})\)\s*$')::DATE
WHERE delivery_date IS NULL
  AND target_audience ~* '^active clients \(\d{4}-\d{2}-\d{2}\)\s*$';

UPDATE public.broadcast_messages
SET delivery_date = TO_DATE(
  SUBSTRING(message FROM 'meals for [A-Za-z]+, (\d{1,2} [A-Za-z]{3})')
    || ' ' || EXTRACT(YEAR FROM created_at AT TIME ZONE 'Africa/Johannesburg')::TEXT,
  'DD Mon YYYY')
WHERE delivery_date IS NULL
  AND title = 'Your lunch is on its way'
  AND message ~ 'meals for [A-Za-z]+, \d{1,2} [A-Za-z]{3}';

-- Nothing already sent is pushed after this migration.
UPDATE public.broadcast_messages SET push_sent_at = created_at WHERE push_sent_at IS NULL;

-- Messages an admin sends to "Active Clients (date)" get their date filled in, and
-- nobody but the push sender can mark a message as pushed.
CREATE OR REPLACE FUNCTION public.prepare_broadcast_message()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.delivery_date IS NULL AND NEW.target_audience ~* '^active clients \(\d{4}-\d{2}-\d{2}\)\s*$' THEN
    NEW.delivery_date := SUBSTRING(NEW.target_audience FROM '\((\d{4}-\d{2}-\d{2})\)\s*$')::DATE;
  END IF;
  NEW.push_claimed_at := NULL;
  NEW.push_sent_at := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS broadcast_prepare ON public.broadcast_messages;
CREATE TRIGGER broadcast_prepare
  BEFORE INSERT ON public.broadcast_messages
  FOR EACH ROW EXECUTE FUNCTION public.prepare_broadcast_message();

-- 2. Out for delivery messages carry their date.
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
        || ' are out for delivery and will arrive at your drop-off point at 12:00.',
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

-- 3. The 12:00 drop-off: one message per customer and date when an order is marked
--    delivered, never twice, however many orders or clicks.
CREATE OR REPLACE FUNCTION public.notify_orders_delivered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  WITH delivered AS (
    SELECT DISTINCT n.user_id, n.target_delivery_date
    FROM new_rows n JOIN old_rows o ON o.id = n.id
    WHERE n.status::TEXT = 'delivered' AND o.status::TEXT <> 'delivered'
  ), recipients AS (
    SELECT d.target_delivery_date,
           'User: ' || COALESCE(NULLIF(TRIM(p.full_name), ''), 'Customer') || ' (' || LOWER(p.email) || ')' AS audience
    FROM delivered d JOIN public.profiles p ON p.id = d.user_id
    WHERE p.email IS NOT NULL
  )
  INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count, delivery_date)
  SELECT
    'Your lunch has been delivered',
    'Your meals for ' || TO_CHAR(r.target_delivery_date, 'FMDay, FMDD Mon')
      || ' are at your drop-off point. Enjoy, and rate them in Orders.',
    r.audience,
    TRUE,
    1,
    r.target_delivery_date
  FROM recipients r
  WHERE NOT EXISTS (
    SELECT 1 FROM public.broadcast_messages b
    WHERE b.title = 'Your lunch has been delivered'
      AND b.delivery_date = r.target_delivery_date
      AND LOWER(b.target_audience) = LOWER(r.audience)
  );
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_orders_delivered() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_notify_delivered ON public.orders;
CREATE TRIGGER orders_notify_delivered
  AFTER UPDATE ON public.orders
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.notify_orders_delivered();

-- 4. The phones and browsers that asked for push notifications. One row per device.
--    Customers never write this table directly; they use the two functions below.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  token TEXT NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 10 AND 1000),
  subscription JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON public.push_subscriptions(user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
GRANT SELECT ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

DROP POLICY IF EXISTS "push_subscriptions_select_own" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_select_own" ON public.push_subscriptions FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- A device belongs to whoever signed in on it last, so a shared phone never receives
-- the previous person's messages.
CREATE OR REPLACE FUNCTION public.register_push_subscription(p_platform TEXT, p_token TEXT, p_subscription JSONB DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.current_user_is_active() THEN
    RETURN FALSE;
  END IF;
  IF p_platform NOT IN ('ios', 'android', 'web') OR p_token IS NULL OR char_length(p_token) NOT BETWEEN 10 AND 1000 THEN
    RAISE EXCEPTION 'Invalid push subscription' USING ERRCODE = '22023';
  END IF;
  IF p_platform = 'web' AND (p_token !~ '^https://' OR p_subscription IS NULL
      OR p_subscription->'keys'->>'p256dh' IS NULL OR p_subscription->'keys'->>'auth' IS NULL) THEN
    RAISE EXCEPTION 'Invalid browser push subscription' USING ERRCODE = '22023';
  END IF;
  IF p_platform <> 'web' AND p_token !~ '^Expo(nent)?PushToken\[.+\]$' THEN
    RAISE EXCEPTION 'Invalid phone push token' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_subscriptions (user_id, platform, token, subscription)
  VALUES (auth.uid(), p_platform, p_token, p_subscription)
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        platform = EXCLUDED.platform,
        subscription = EXCLUDED.subscription,
        updated_at = NOW();
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.register_push_subscription(TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_subscription(TEXT, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.unregister_push_subscription(p_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN FALSE;
  END IF;
  DELETE FROM public.push_subscriptions WHERE token = p_token AND user_id = auth.uid();
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.unregister_push_subscription(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_push_subscription(TEXT) TO authenticated;

-- 5. Who a message reaches. Mirrors broadcast_is_for_me, for customers only.
CREATE OR REPLACE FUNCTION public.broadcast_audience_user_ids(p_audience TEXT)
RETURNS TABLE (user_id UUID)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_audience TEXT := LOWER(TRIM(COALESCE(p_audience, 'all')));
  v_date_text TEXT := SUBSTRING(LOWER(TRIM(COALESCE(p_audience, ''))) FROM '^active clients \((\d{4}-\d{2}-\d{2})\)$');
BEGIN
  IF v_audience IN ('all', 'all customers', 'all companies') THEN
    RETURN QUERY SELECT p.id FROM public.profiles p
      WHERE p.role::TEXT = 'user' AND NOT COALESCE(p.is_suspended, FALSE) AND p.company_id IS NOT NULL;
  ELSIF v_audience LIKE 'user:%' THEN
    RETURN QUERY SELECT p.id FROM public.profiles p
      WHERE p.role::TEXT = 'user' AND p.email IS NOT NULL
        AND POSITION('(' || LOWER(p.email) || ')' IN v_audience) > 0;
  ELSIF v_date_text IS NOT NULL THEN
    RETURN QUERY SELECT DISTINCT o.user_id FROM public.orders o
      JOIN public.profiles p ON p.id = o.user_id
      WHERE o.target_delivery_date = v_date_text::DATE
        AND o.status::TEXT NOT IN ('pending_payment', 'cancelled')
        AND p.role::TEXT = 'user' AND NOT COALESCE(p.is_suspended, FALSE);
  ELSE
    RETURN QUERY SELECT p.id FROM public.profiles p
      JOIN public.companies c ON c.id = p.company_id
      WHERE LOWER(c.name) = v_audience
        AND p.role::TEXT = 'user' AND NOT COALESCE(p.is_suspended, FALSE);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.broadcast_audience_user_ids(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.broadcast_audience_user_ids(TEXT) TO service_role;

-- 6. Hands the push sender the messages still to push, one row per device, with the
--    order each recipient should land on. A message is held for 10 minutes while
--    being sent, and is only pushed within 6 hours of being written: a late lunch
--    alert is worse than none.
CREATE OR REPLACE FUNCTION public.claim_push_deliveries()
RETURNS TABLE (
  message_id UUID,
  title TEXT,
  body TEXT,
  delivery_date DATE,
  user_id UUID,
  order_id UUID,
  platform TEXT,
  token TEXT,
  subscription JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT b.id FROM public.broadcast_messages b
    WHERE b.push_sent_at IS NULL
      AND b.is_active
      AND b.created_at > NOW() - INTERVAL '6 hours'
      AND (b.push_claimed_at IS NULL OR b.push_claimed_at < NOW() - INTERVAL '10 minutes')
    ORDER BY b.created_at
    LIMIT 50
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.broadcast_messages b
    SET push_claimed_at = NOW()
    FROM due WHERE b.id = due.id
    RETURNING b.id, b.title, b.message, b.delivery_date, b.target_audience
  )
  SELECT c.id, c.title, c.message, c.delivery_date, a.user_id,
         (SELECT o.id FROM public.orders o
           WHERE o.user_id = a.user_id AND o.target_delivery_date = c.delivery_date
             AND o.status::TEXT NOT IN ('pending_payment', 'cancelled')
           ORDER BY o.created_at LIMIT 1),
         s.platform, s.token, s.subscription
  FROM claimed c
  -- LEFT joins: a message nobody can receive still comes back once, with no token,
  -- so the sender marks it done.
  LEFT JOIN LATERAL public.broadcast_audience_user_ids(c.target_audience) a ON TRUE
  LEFT JOIN public.push_subscriptions s ON s.user_id = a.user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_push_deliveries() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_push_deliveries() TO service_role;

CREATE OR REPLACE FUNCTION public.finish_push_deliveries(p_message_ids UUID[], p_dead_tokens TEXT[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.broadcast_messages SET push_sent_at = NOW() WHERE id = ANY(p_message_ids);
  DELETE FROM public.push_subscriptions WHERE token = ANY(COALESCE(p_dead_tokens, ARRAY[]::TEXT[]));
END;
$$;
REVOKE ALL ON FUNCTION public.finish_push_deliveries(UUID[], TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_push_deliveries(UUID[], TEXT[]) TO service_role;

-- 7. Asks push-dispatch to send as soon as messages are written. The call is queued
--    and runs after the message is saved, so a push problem never stops a message.
CREATE OR REPLACE FUNCTION public.request_push_dispatch()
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
      url := 'https://hazlxumtnlgdvuyluxfp.supabase.co/functions/v1/push-dispatch',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      body := '{}'::jsonb
    );
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.request_push_dispatch() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS broadcast_push ON public.broadcast_messages;
CREATE TRIGGER broadcast_push
  AFTER INSERT ON public.broadcast_messages
  FOR EACH STATEMENT EXECUTE FUNCTION public.request_push_dispatch();

COMMIT;

-- Optional, after COMMIT: retry anything a dropped call missed, every 5 minutes.
-- SELECT cron.schedule('push-dispatch-retry', '*/5 * * * *', $job$
--   SELECT net.http_post(
--     url := 'https://hazlxumtnlgdvuyluxfp.supabase.co/functions/v1/push-dispatch',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'manifest_cron_secret')),
--     body := '{}'::jsonb)
--   WHERE EXISTS (SELECT 1 FROM public.broadcast_messages
--     WHERE push_sent_at IS NULL AND created_at > NOW() - INTERVAL '6 hours');
-- $job$);
