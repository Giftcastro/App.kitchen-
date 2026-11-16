-- YKC V17: the weekly Chef's Choice rotation, rating rules, Chef's Choice categories and
-- cleanup of abandoned checkouts.
--
-- 1-4. The 8-week rotation now moves on by itself every Monday (week 1, 2, 3 ... 8, 1).
--      Before this the database only stored "week 1 is active" with no date, so the app
--      showed week 1 as the coming week forever. An admin override ("use week 3") starts
--      at the next Monday customers can still order for, and the count carries on from
--      there (3, 4, 5 ...). Weeks already open for ordering never change.
-- 5.   Checkout refuses a Chef's Choice meal from the wrong week for its delivery date.
-- 6.   Ratings: sent once and then locked, 1-3 stars need a comment, and only within
--      14 days of the delivery date.
-- 7.   Chef's Choice gets one category per daily slot, each with its own image.
-- 8.   Checkouts that were never paid are deleted after 7 days.
--
-- Safe to run more than once. Run the whole file at once, as postgres.

BEGIN;

-- 1. The schedule. Each row says "from this Monday, the rotation is on this week".
--    Weeks after it count up from there; earlier rows stay as history.
CREATE TABLE IF NOT EXISTS public.cycle_schedule (
  starts_on DATE PRIMARY KEY CHECK (EXTRACT(ISODOW FROM starts_on) = 1),
  week_number INT NOT NULL CHECK (week_number BETWEEN 1 AND 8),
  set_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cycle_schedule ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cycle_schedule_select" ON public.cycle_schedule;
CREATE POLICY "cycle_schedule_select" ON public.cycle_schedule FOR SELECT USING (TRUE);
-- No write policies: changes go through admin_set_cycle_week only.
REVOKE INSERT, UPDATE, DELETE ON public.cycle_schedule FROM anon, authenticated;

-- First row: keep what customers see today. The app treated the active week as the
-- coming ordering week (this Monday until Thursday 11:59, otherwise next Monday).
INSERT INTO public.cycle_schedule (starts_on, week_number)
SELECT
  CASE
    WHEN EXTRACT(ISODOW FROM n) < 4 OR (EXTRACT(ISODOW FROM n) = 4 AND n::TIME < TIME '11:59')
      THEN DATE_TRUNC('week', n)::DATE
    ELSE DATE_TRUNC('week', n)::DATE + 7
  END,
  COALESCE((SELECT week_number FROM public.cycle_rotations WHERE is_active_now ORDER BY week_number LIMIT 1), 1)
FROM (SELECT NOW() AT TIME ZONE 'Africa/Johannesburg' AS n) t
WHERE NOT EXISTS (SELECT 1 FROM public.cycle_schedule);

-- 2. Which rotation week a delivery date falls in. Mirrors src/utils/cycleWeek.ts.
CREATE OR REPLACE FUNCTION public.cycle_week_for_date(p_date DATE)
RETURNS INT
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH target AS (SELECT DATE_TRUNC('week', p_date)::DATE AS monday),
  anchor AS (
    SELECT s.starts_on, s.week_number
    FROM public.cycle_schedule s, target t
    ORDER BY (s.starts_on <= t.monday) DESC,
             CASE WHEN s.starts_on <= t.monday THEN s.starts_on END DESC,
             s.starts_on ASC
    LIMIT 1
  )
  SELECT COALESCE(
    (SELECT (((a.week_number - 1 + ((t.monday - a.starts_on) / 7)) % 8) + 8) % 8 + 1
     FROM anchor a, target t),
    1
  );
$$;
GRANT EXECUTE ON FUNCTION public.cycle_week_for_date(DATE) TO anon, authenticated;

-- 3. The first Monday an override can start on: the next Monday whose 09:00 ordering
--    cutoff has not passed. Earlier Mondays may already have orders.
CREATE OR REPLACE FUNCTION public.next_cycle_override_monday()
RETURNS DATE
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now TIMESTAMP := NOW() AT TIME ZONE 'Africa/Johannesburg';
  v_monday DATE := DATE_TRUNC('week', v_now)::DATE + 7;
BEGIN
  WHILE v_now >= public.order_cutoff_for(v_monday) LOOP
    v_monday := v_monday + 7;
  END LOOP;
  RETURN v_monday;
END;
$$;
GRANT EXECUTE ON FUNCTION public.next_cycle_override_monday() TO authenticated;

-- Keeps the old is_active_now flag pointing at this calendar week, for reports and DataGrip.
CREATE OR REPLACE FUNCTION public.sync_cycle_active_flag()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.cycle_rotations
  SET is_active_now = (week_number = public.cycle_week_for_date((NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE))
  WHERE is_active_now IS DISTINCT FROM
        (week_number = public.cycle_week_for_date((NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE));
$$;
REVOKE ALL ON FUNCTION public.sync_cycle_active_flag() FROM PUBLIC, anon, authenticated;

-- 4. The admin override. Returns the Monday it takes effect.
CREATE OR REPLACE FUNCTION public.admin_set_cycle_week(p_week INT)
RETURNS DATE
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_starts DATE;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can change the rotation' USING ERRCODE = '42501';
  END IF;
  IF p_week IS NULL OR p_week NOT BETWEEN 1 AND 8 THEN
    RAISE EXCEPTION 'Choose a week from 1 to 8' USING ERRCODE = '22023';
  END IF;

  v_starts := public.next_cycle_override_monday();

  INSERT INTO public.cycle_schedule (starts_on, week_number, set_by)
  VALUES (v_starts, p_week, auth.uid())
  ON CONFLICT (starts_on) DO UPDATE
    SET week_number = EXCLUDED.week_number, set_by = EXCLUDED.set_by, created_at = NOW();

  PERFORM public.sync_cycle_active_flag();
  RETURN v_starts;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_cycle_week(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_cycle_week(INT) TO authenticated;

SELECT public.sync_cycle_active_flag();

-- Open apps hear about overrides straight away.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'cycle_schedule'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.cycle_schedule;
  END IF;
END$$;

-- 5. Checkout: a Chef's Choice meal must come from its delivery date's week.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure);
  v_marker TEXT := 'OR v_parts[2] !~ ''^[1-8]$''';
BEGIN
  IF POSITION('cycle_week_for_date' IN v_def) = 0 THEN
    IF POSITION(v_marker IN v_def) = 0 THEN
      RAISE EXCEPTION 'create_checkout has changed; update this migration';
    END IF;
    EXECUTE REPLACE(v_def, v_marker,
      v_marker || E'\n           OR v_parts[2] <> public.cycle_week_for_date(v_date)::TEXT');
  END IF;
END$$;

-- 6. Ratings. Admins and scheduled jobs (no signed-in user) may still clear a rating,
--    which the retention and delivery-day repairs rely on.
CREATE OR REPLACE FUNCTION public.guard_order_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE;
BEGIN
  IF NEW.rating_score IS NOT DISTINCT FROM OLD.rating_score
     AND NEW.rating_feedback IS NOT DISTINCT FROM OLD.rating_feedback THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF OLD.rating_score IS NOT NULL THEN
    RAISE EXCEPTION 'This order has already been rated. Ratings cannot be changed.'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.rating_score IS NULL THEN
    RAISE EXCEPTION 'Choose a rating from 1 to 5 stars' USING ERRCODE = '22023';
  END IF;
  IF NEW.rating_score <= 3 AND char_length(TRIM(COALESCE(NEW.rating_feedback, ''))) = 0 THEN
    RAISE EXCEPTION 'Please tell us what went wrong for ratings of 3 stars or fewer'
      USING ERRCODE = '22023';
  END IF;
  IF OLD.target_delivery_date IS NULL OR v_today > OLD.target_delivery_date + 14 THEN
    RAISE EXCEPTION 'Ratings close 14 days after delivery' USING ERRCODE = '42501';
  END IF;

  NEW.rating_feedback := NULLIF(TRIM(NEW.rating_feedback), '');
  NEW.rated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_rating ON public.orders;
CREATE TRIGGER trg_guard_order_rating
  BEFORE UPDATE OF rating_score, rating_feedback ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_rating();

-- 7. Chef's Choice categories: one per daily slot, shown like the Standard Classics.
--    cat_chefs_choice stays: checkout reads Chef's Choice add-ons from it.
--    Images can be changed later in Admin > Menu.
INSERT INTO public.menu_categories (id, name, slug, menu_type, hero_image_url, display_order, is_active, add_ons)
VALUES
  ('cat_chefs_main', 'MAIN MEAL OF THE DAY', 'chefs-main', 'chefs_choice',
   'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80', 1, TRUE, '[]'),
  ('cat_chefs_veg', 'VEGETARIAN MEAL OF THE DAY', 'chefs-vegetarian', 'chefs_choice',
   'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80', 2, TRUE, '[]'),
  ('cat_chefs_healthy', 'HEALTHY MEAL OF THE DAY', 'chefs-healthy', 'chefs_choice',
   'https://images.unsplash.com/photo-1547496502-affa22d38842?w=1200&auto=format&fit=crop&q=80', 3, TRUE, '[]'),
  ('cat_chefs_curry', 'CURRY OF THE DAY', 'chefs-curry', 'chefs_choice',
   'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=1200&auto=format&fit=crop&q=80', 4, TRUE, '[]'),
  ('cat_chefs_sandwich', 'GOURMET SANDWICH OF THE DAY', 'chefs-sandwich', 'chefs_choice',
   'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=1200&auto=format&fit=crop&q=80', 5, TRUE, '[]')
ON CONFLICT (id) DO NOTHING;

-- 8. Checkouts never paid: hidden from the app, deleted after 7 days. The week's grace
--    lets a late PayFast confirmation still find its order. Their meals go with them;
--    a complaint that named one keeps the complaint and loses the link.
CREATE OR REPLACE FUNCTION public.purge_abandoned_checkouts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.orders
  WHERE status::TEXT IN ('cancelled', 'pending_payment')
    AND created_at < NOW() - INTERVAL '7 days';
  GET DIAGNOSTICS v_count = ROW_COUNT;

  DELETE FROM public.payment_intents pi
  WHERE pi.status IN ('pending', 'cancelled', 'failed')
    AND pi.created_at < NOW() - INTERVAL '7 days'
    AND NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.payment_intent_id = pi.id);

  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.purge_abandoned_checkouts() FROM PUBLIC, anon, authenticated;

-- 01:30 SAST nightly, and 00:05 SAST every Monday for the active-week flag.
SELECT cron.schedule('purge-abandoned-checkouts', '30 23 * * *', $job$SELECT public.purge_abandoned_checkouts()$job$);
SELECT cron.schedule('sync-cycle-week', '5 22 * * 0', $job$SELECT public.sync_cycle_active_flag()$job$);

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v17_cycle_ratings_and_cleanup',
        'Weekly rotation with overrides; locked ratings with 14-day window; Chef''s Choice slot categories; abandoned checkouts purged after 7 days')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- Check afterwards (each on its own):
--   SELECT * FROM public.cycle_schedule;
--   SELECT d, public.cycle_week_for_date(d) FROM generate_series(CURRENT_DATE, CURRENT_DATE + 63, 7) d;
--   SELECT jobname, schedule, active FROM cron.job ORDER BY jobname;
