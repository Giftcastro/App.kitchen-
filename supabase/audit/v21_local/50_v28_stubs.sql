-- Stand-ins v28 needs on the local copy. LOCAL ONLY. run_local_tests.sh loads the real
-- v10 customer order guard just before this file.
CREATE OR REPLACE FUNCTION public.current_user_is_active() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS
  $$ SELECT COALESCE((SELECT NOT is_suspended FROM public.profiles WHERE id = auth.uid()), FALSE) $$;

-- As production (v6): the guard runs before every insert and update of an order.
DROP TRIGGER IF EXISTS trg_guard_customer_order_changes ON public.orders;
CREATE TRIGGER trg_guard_customer_order_changes BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_customer_order_changes();

-- As production (v7): customers cannot write payment intents, and the v7 checks with generated names.
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payment_intents_select_own" ON public.payment_intents;
CREATE POLICY "payment_intents_select_own" ON public.payment_intents FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.current_user_is_staff());
ALTER TABLE public.payment_intents ADD CHECK (amount > 0),
  ADD CHECK (status IN ('pending', 'paid', 'failed', 'cancelled', 'amount_mismatch'));

-- Order columns production has that the real guard reads by name.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS itn_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rating_feedback TEXT;
