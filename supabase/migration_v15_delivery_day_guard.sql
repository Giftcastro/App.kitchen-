-- YKC V15: an order can only go out for delivery or be marked delivered on or after its
-- delivery day (SAST). Before this, "Mark as Delivered" with "All Dates" selected also
-- marked future orders delivered, and customers then saw them under Order History.
-- Step 2 puts any order already marked that way back to Scheduled.
-- Safe to run more than once. Run the whole file at once.

BEGIN;

-- 1. The rule, for everyone: customers, staff, admins and scheduled jobs.
CREATE OR REPLACE FUNCTION public.guard_order_delivery_day()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status::TEXT IN ('out_for_delivery', 'delivered')
     AND NEW.status::TEXT IS DISTINCT FROM OLD.status::TEXT
     AND NEW.target_delivery_date > (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE THEN
    RAISE EXCEPTION 'Order % is for %. It can go out for delivery or be marked delivered only on that day.',
      NEW.order_number, TO_CHAR(NEW.target_delivery_date, 'FMDay, FMDD Mon')
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_delivery_day ON public.orders;
CREATE TRIGGER trg_guard_order_delivery_day
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_delivery_day();

-- 2. Repair: future orders already marked out for delivery or delivered go back to
--    Scheduled. Ratings on them are cleared, since the meal has not been eaten yet.
--    To see which orders this touches first, run on its own:
--      SELECT order_number, target_delivery_date, status, rating_score
--      FROM public.orders
--      WHERE status IN ('out_for_delivery', 'delivered')
--        AND target_delivery_date > (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE;
UPDATE public.orders
SET status = 'paid_scheduled',
    stage = 1,
    rating_score = NULL,
    rating_feedback = NULL,
    rated_at = NULL,
    updated_at = NOW()
WHERE status IN ('out_for_delivery', 'delivered')
  AND target_delivery_date > (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v15_delivery_day_guard', 'Orders cannot be dispatched or delivered before their delivery day; future ones repaired')
ON CONFLICT (version) DO NOTHING;

COMMIT;
