-- YKC V23: every meal discount counts at checkout, and admins can give one person their own
-- discount on top of their company's.
-- Requires v21. Safe to run more than once. Run the whole file at once, as postgres.
--
-- Each day's order is priced on its own, as before. The meals in that order are reduced by,
-- in this order:
--   1. the company discount (companies.discount_type / discount_value): a % of the meals,
--      or a Rand amount off the meals;
--   2. the company meal subsidy (companies.meal_subsidy_amount): a Rand amount off the meals.
--      It was saved before but not used; now it counts;
--   3. the person's own discount (personal_discounts): a % of the meals, or a Rand amount.
--      It is added on top of the company's, never instead of it.
-- A percentage is always worked out on the full price of the meals, so 10% (company) plus 5%
-- (personal) is 15% off. Together they never take the meals below R0, and none of them
-- reduce the delivery fee.
--
-- 1. personal_discounts: one row per person. Only admins add, change or remove one. A person
--    can read only their own; kitchen staff cannot read them.
-- 2. orders: the amount of each reduction is kept on the order (company_discount_zar,
--    meal_subsidy_zar, personal_discount_*), for the tax invoice. discount_zar stays the total
--    of all three, so item_subtotal - discount_zar + delivery_fee = total_amount, as before.
--    vat_amount now holds the VAT included in the total (total x 15/115), not 0.
-- 3. create_checkout is patched in place, as v11, v17 and v21 did.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.applied_migrations WHERE version = 'v21_modular_chefs_cycle') THEN
    RAISE EXCEPTION 'Run migration_v21_modular_chefs_cycle.sql before this file';
  END IF;
END$$;

-- ============================================================================
-- 1. Company meal subsidy and personal discounts
-- ============================================================================
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS meal_subsidy_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00;
UPDATE public.companies SET meal_subsidy_amount = 0 WHERE meal_subsidy_amount IS NULL OR meal_subsidy_amount < 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'companies_meal_subsidy_range') THEN
    ALTER TABLE public.companies ADD CONSTRAINT companies_meal_subsidy_range
      CHECK (meal_subsidy_amount >= 0 AND meal_subsidy_amount <= 1000);
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS public.personal_discounts (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  discount_type TEXT NOT NULL,
  discount_value NUMERIC(10, 2) NOT NULL,
  note TEXT,
  set_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT personal_discounts_type CHECK (discount_type IN ('percentage', 'fixed_zar')),
  CONSTRAINT personal_discounts_value CHECK (
    discount_value > 0
    AND (discount_type <> 'percentage' OR discount_value <= 100)
    AND (discount_type <> 'fixed_zar' OR discount_value <= 1000)
  ),
  CONSTRAINT personal_discounts_note CHECK (note IS NULL OR LENGTH(note) <= 200)
);

ALTER TABLE public.personal_discounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.personal_discounts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.personal_discounts TO authenticated;

DROP POLICY IF EXISTS "personal_discounts_read" ON public.personal_discounts;
CREATE POLICY "personal_discounts_read" ON public.personal_discounts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "personal_discounts_admin_write" ON public.personal_discounts;
CREATE POLICY "personal_discounts_admin_write" ON public.personal_discounts FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Who set it, and when, always comes from the server.
CREATE OR REPLACE FUNCTION public.stamp_personal_discount()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.set_by := auth.uid();
  NEW.updated_at := NOW();
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := NOW();
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.user_id := OLD.user_id;
  END IF;
  NEW.note := NULLIF(TRIM(NEW.note), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_personal_discount ON public.personal_discounts;
CREATE TRIGGER trg_stamp_personal_discount
  BEFORE INSERT OR UPDATE ON public.personal_discounts
  FOR EACH ROW EXECUTE FUNCTION public.stamp_personal_discount();

-- ============================================================================
-- 2. What each order was given
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS company_discount_zar NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS meal_subsidy_zar NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS personal_discount_type TEXT,
  ADD COLUMN IF NOT EXISTS personal_discount_value NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS personal_discount_zar NUMERIC(10, 2);

-- ============================================================================
-- 3. Checkout
-- ============================================================================
-- Fails loudly, changing nothing, if the function no longer looks as expected.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure);
  v_new TEXT;
  m TEXT;

  -- Each marker must appear exactly once.
  m_decl TEXT := '  v_lines JSONB;';
  m_company TEXT := 'v_company_id := v_profile.company_id;';
  m_total TEXT := 'v_total := ROUND(GREATEST(v_subtotal - v_discount, 0) + v_fee, 2);';
  m_cols TEXT := 'discount_zar, delivery_fee, vat_amount, total_amount';
  m_values TEXT := 'v_discount, v_fee, 0, v_total';
BEGIN
  IF POSITION('personal_discounts' IN v_def) > 0 THEN
    RETURN; -- Already applied.
  END IF;
  IF POSITION('cycle_day_dishes' IN v_def) = 0 THEN
    RAISE EXCEPTION 'create_checkout does not have the v21 changes; run v21 first';
  END IF;

  FOREACH m IN ARRAY ARRAY[m_decl, m_company, m_total, m_cols, m_values] LOOP
    IF (LENGTH(v_def) - LENGTH(REPLACE(v_def, m, ''))) / LENGTH(m) <> 1 THEN
      RAISE EXCEPTION 'create_checkout has changed (marker "%"); update migration v23', m;
    END IF;
  END LOOP;
  v_new := v_def;

  v_new := REPLACE(v_new, m_decl, m_decl || E'
  v_personal_type TEXT;
  v_personal_value NUMERIC;
  v_company_discount NUMERIC;
  v_subsidy NUMERIC;
  v_personal_discount NUMERIC;
  v_meals_left NUMERIC;');

  -- The person's own discount, read once for the whole checkout.
  v_new := REPLACE(v_new, m_company, m_company || E'
  SELECT pd.discount_type, pd.discount_value INTO v_personal_type, v_personal_value
  FROM public.personal_discounts pd WHERE pd.user_id = v_uid;');

  -- v_discount holds the company discount at this point (worked out just above, as before).
  v_new := REPLACE(v_new, m_total, $calc$v_company_discount := LEAST(v_discount, v_subtotal);
    v_meals_left := v_subtotal - v_company_discount;
    v_subsidy := LEAST(ROUND(GREATEST(COALESCE((v_company ->> 'meal_subsidy_amount')::NUMERIC, 0), 0), 2), v_meals_left);
    v_meals_left := v_meals_left - v_subsidy;
    v_personal_discount := CASE
      WHEN v_personal_type = 'fixed_zar' THEN LEAST(ROUND(GREATEST(v_personal_value, 0), 2), v_meals_left)
      WHEN v_personal_type = 'percentage' THEN LEAST(ROUND(v_subtotal * LEAST(GREATEST(v_personal_value, 0), 100) / 100, 2), v_meals_left)
      ELSE 0 END;
    v_discount := v_company_discount + v_subsidy + v_personal_discount;
    v_total := ROUND(GREATEST(v_subtotal - v_discount, 0) + v_fee, 2);$calc$);

  v_new := REPLACE(v_new, m_cols, m_cols
    || ', company_discount_zar, meal_subsidy_zar, personal_discount_type, personal_discount_value, personal_discount_zar');
  v_new := REPLACE(v_new, m_values, 'v_discount, v_fee, ROUND(v_total * 15 / 115, 2), v_total'
    || ', v_company_discount, v_subsidy, v_personal_type, v_personal_value, v_personal_discount');

  EXECUTE v_new;
END$$;

-- ============================================================================
-- 4. Live updates and record
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'personal_discounts'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_discounts;
  END IF;
END$$;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v23_meal_discounts',
        'Company meal subsidy counts at checkout; personal discounts on top of the company discount; each reduction kept on the order')
ON CONFLICT (version) DO NOTHING;

COMMIT;
