-- =====================================================================
-- YOUR KITCHEN CO. (YKC) - MIGRATION V35
-- Run in the Supabase SQL editor (or DataGrip as postgres), whole file
-- selected, after v31. Safe to re-run.
--
-- Declined cards and cancelled payments. When the customer leaves the
-- PayFast page through "Cancel" (for example after a declined card),
-- the app now closes that checkout at once instead of leaving it open
-- for 60 minutes. That frees one of the 5 checkout attempts allowed
-- per 10 minutes, so the customer can try again straight away.
--
-- Safe against a late payment: confirm_payfast_payment (v7) still marks
-- a cancelled checkout paid, and revives its cancelled orders, if
-- PayFast later confirms a COMPLETE payment for it.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.cancel_my_checkout(p_intent UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_status TEXT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in to manage your checkout' USING ERRCODE = '42501';
  END IF;

  -- Only the caller's own checkout; someone else's looks the same as a missing one.
  SELECT status INTO v_status FROM public.payment_intents
  WHERE id = p_intent AND user_id = v_user
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'unknown_intent';
  END IF;

  -- Paid, covered, failed or already cancelled: nothing changes, the caller learns the state.
  IF v_status <> 'pending' THEN
    RETURN v_status;
  END IF;

  UPDATE public.payment_intents SET status = 'cancelled', completed_at = NOW()
  WHERE id = p_intent;
  UPDATE public.orders SET status = 'cancelled', updated_at = NOW()
  WHERE payment_intent_id = p_intent AND user_id = v_user AND status = 'pending_payment';
  RETURN 'cancelled';
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_my_checkout(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_checkout(UUID) TO authenticated;

COMMIT;

-- Check: expect one row, security_definer = true.
-- SELECT proname, prosecdef AS security_definer FROM pg_proc WHERE proname = 'cancel_my_checkout';
