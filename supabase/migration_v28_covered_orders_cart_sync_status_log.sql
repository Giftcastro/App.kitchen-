-- =====================================================================
-- YOUR KITCHEN CO. (YKC) - MIGRATION V28
-- Run in DataGrip as postgres, whole file selected, after v27. Safe to re-run.
-- Requires v24 (create_checkout with meal options). Deploy the updated
-- payfast-create-payment function and release the app update with it.
--
-- 1. Orders fully covered by discounts (R 0). Until now checkout refused them,
--    because PayFast cannot take less than R 5. create_checkout now confirms
--    them itself: no PayFast, payment method "Company benefits". A total from
--    R 0.01 to R 4.99 is still refused, as before.
-- 2. saved_carts: the unpaid cart follows the person between devices. One row
--    per person; only that person can read or change it.
-- 3. order_status_log: every change of an order's status, who made it
--    (admin, chef, customer, or system for scheduled jobs and PayFast) and
--    when. Written by a trigger only; staff can read it.
-- =====================================================================

BEGIN;

-- ============================================================================
-- 1. Fully covered orders
-- ============================================================================

-- Payment intents may now be R 0, with status 'covered'. The v7 checks are found by
-- what they check (their names were generated), dropped and added back named.
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.payment_intents'::regclass AND contype = 'c'
      AND (pg_get_constraintdef(oid) ~* '\mamount\M' OR pg_get_constraintdef(oid) ~* '\mstatus\M')
  LOOP
    EXECUTE format('ALTER TABLE public.payment_intents DROP CONSTRAINT %I', c.conname);
  END LOOP;
END$$;
ALTER TABLE public.payment_intents
  ADD CONSTRAINT payment_intents_amount_check CHECK (amount >= 0),
  ADD CONSTRAINT payment_intents_status_check
    CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'amount_mismatch', 'covered'));

-- The customer order guard lets exactly one more change through: create_checkout
-- confirming a R 0 order of a 'covered' intent. Only create_checkout can mark an intent
-- covered (customers have no write access to payment_intents), and it does so only when
-- the whole checkout is R 0. Nothing but the status and payment fields may change.
-- Patched in place, like checkout; fails loudly, changing nothing, if the guard has changed.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.guard_customer_order_changes()'::regprocedure);
  m TEXT := '  v_old := to_jsonb(OLD);';
BEGIN
  IF POSITION('''covered''' IN v_def) > 0 THEN
    RETURN; -- Already applied.
  END IF;
  IF (LENGTH(v_def) - LENGTH(REPLACE(v_def, m, ''))) / LENGTH(m) <> 1 THEN
    RAISE EXCEPTION 'guard_customer_order_changes has changed (marker "%"); update migration v28', m;
  END IF;
  EXECUTE REPLACE(v_def, m, $g$  -- v28: create_checkout confirming an order that discounts cover in full.
  IF OLD.status::TEXT = 'pending_payment' AND NEW.status::TEXT = 'paid_scheduled'
     AND OLD.total_amount = 0
     AND EXISTS (
       SELECT 1 FROM public.payment_intents pi
       WHERE pi.id = OLD.payment_intent_id AND pi.user_id = OLD.user_id
         AND pi.status = 'covered' AND pi.amount = 0
     )
     AND (to_jsonb(NEW) - ARRAY['status', 'stage', 'payment_method', 'payment_reference', 'updated_at'])
       = (to_jsonb(OLD) - ARRAY['status', 'stage', 'payment_method', 'payment_reference', 'updated_at']) THEN
    RETURN NEW;
  END IF;

$g$ || m);
END$$;

-- Checkout: when every day's order is R 0, confirm them here instead of refusing.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure);
  m TEXT := '  IF v_grand < 5 THEN';
BEGIN
  IF POSITION('''covered''' IN v_def) > 0 THEN
    RETURN; -- Already applied.
  END IF;
  IF POSITION('dish_option_groups' IN v_def) = 0 THEN
    RAISE EXCEPTION 'create_checkout does not have the v24 changes; run v24 first';
  END IF;
  IF (LENGTH(v_def) - LENGTH(REPLACE(v_def, m, ''))) / LENGTH(m) <> 1 THEN
    RAISE EXCEPTION 'create_checkout has changed (marker "%"); update migration v28', m;
  END IF;
  EXECUTE REPLACE(v_def, m, $c$  -- v28: discounts cover the whole checkout, so there is nothing to pay. PayFast is
  -- skipped and the orders are confirmed here, in the same transaction that priced them.
  IF v_grand = 0 THEN
    UPDATE public.payment_intents
       SET amount = 0, status = 'covered', completed_at = NOW()
     WHERE id = v_intent;
    UPDATE public.orders
       SET status = 'paid_scheduled', stage = 1, payment_method = 'Company benefits',
           payment_reference = 'COVERED-' || UPPER(SUBSTR(REPLACE(v_intent::TEXT, '-', ''), 1, 10)),
           updated_at = NOW()
     WHERE payment_intent_id = v_intent AND status::TEXT = 'pending_payment';
    RETURN jsonb_build_object(
      'intentId', v_intent,
      'amount', 0,
      'covered', TRUE,
      'email', v_profile.email,
      'fullName', v_profile.full_name,
      'orderNumbers', v_numbers
    );
  END IF;

$c$ || m);
END$$;

-- ============================================================================
-- 2. The cart follows the person between devices
-- ============================================================================
-- The app keeps the same list it saves on the device (src/utils/savedCart.ts) and checks
-- it the same way when it comes back. Checkout prices everything again on the server, so
-- what is stored here can never change what is charged.
CREATE TABLE IF NOT EXISTS public.saved_carts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT saved_carts_items_check CHECK (
    jsonb_typeof(items) = 'array'
    AND jsonb_array_length(items) <= 100
    AND octet_length(items::TEXT) <= 262144
  )
);
ALTER TABLE public.saved_carts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.stamp_saved_cart()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- The server's clock decides which copy is newest, never a device's.
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_stamp_saved_cart ON public.saved_carts;
CREATE TRIGGER trg_stamp_saved_cart BEFORE INSERT OR UPDATE ON public.saved_carts
  FOR EACH ROW EXECUTE FUNCTION public.stamp_saved_cart();

-- Only the person themselves. Staff have no reason to see an unpaid cart.
DROP POLICY IF EXISTS "saved_carts_own" ON public.saved_carts;
CREATE POLICY "saved_carts_own" ON public.saved_carts FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "block_suspended" ON public.saved_carts;
CREATE POLICY "block_suspended" ON public.saved_carts AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.current_user_is_active()) WITH CHECK (public.current_user_is_active());
REVOKE ALL ON public.saved_carts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_carts TO authenticated;

-- ============================================================================
-- 3. Order status log
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.order_status_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  -- Who made the change. NULL with actor 'system' for scheduled jobs and PayFast;
  -- NULL with another actor once that account has been deleted.
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor TEXT NOT NULL CHECK (actor IN ('admin', 'chef', 'customer', 'system')),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_status_log_changed ON public.order_status_log(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_status_log_order ON public.order_status_log(order_id, changed_at);
ALTER TABLE public.order_status_log ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status::TEXT IS NOT DISTINCT FROM OLD.status::TEXT THEN
    RETURN NULL;
  END IF;
  IF v_uid IS NOT NULL THEN
    SELECT role::TEXT INTO v_role FROM public.profiles WHERE id = v_uid;
  END IF;
  INSERT INTO public.order_status_log (order_id, from_status, to_status, changed_by, actor)
  VALUES (
    NEW.id,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.status::TEXT END,
    NEW.status::TEXT,
    v_uid,
    CASE
      WHEN v_uid IS NULL THEN 'system'
      WHEN v_role IN ('admin', 'chef') THEN v_role
      ELSE 'customer'
    END
  );
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_order_status_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_log_order_status ON public.orders;
CREATE TRIGGER trg_log_order_status AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_status_change();

-- Staff read it (chefs included: view only). Nobody writes it except the trigger.
DROP POLICY IF EXISTS "order_status_log_read_staff" ON public.order_status_log;
CREATE POLICY "order_status_log_read_staff" ON public.order_status_log FOR SELECT TO authenticated
  USING (public.current_user_is_staff());
REVOKE ALL ON public.order_status_log FROM anon, authenticated;
GRANT SELECT ON public.order_status_log TO authenticated;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v28_covered_orders_cart_sync_status_log',
        'R 0 checkouts confirmed without PayFast; saved_carts; order_status_log')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- After COMMIT, check (expect 3 rows, each TRUE):
-- SELECT 'checkout' AS part, POSITION('''covered''' IN pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure)) > 0
-- UNION ALL SELECT 'guard', POSITION('''covered''' IN pg_get_functiondef('public.guard_customer_order_changes()'::regprocedure)) > 0
-- UNION ALL SELECT 'tables', to_regclass('public.saved_carts') IS NOT NULL AND to_regclass('public.order_status_log') IS NOT NULL;
