-- YKC V12: client email routing, customer-visible contact addresses, orders
-- linked to their company, and no paid order without meals.
-- Safe to run more than once.

BEGIN;

-- 1. Client request (10 Nov 2026): every mailbox except Platform Master goes to
--    iwantykc@csggroup.co.za. See PROJECT_DOCUMENTATION.md, "Email routing",
--    for why one shared mailbox is a risk. Admins can change these later in
--    Admin > Settings; this only sets the starting values.
INSERT INTO public.platform_settings (setting_key, setting_value, updated_at)
VALUES (
  'email_routing_directory',
  jsonb_build_object(
    'helpSupport', 'iwantykc@csggroup.co.za',
    'billingInvoices', 'iwantykc@csggroup.co.za',
    'kitchen', 'iwantykc@csggroup.co.za',
    'appSender', 'iwantykc@csggroup.co.za',
    'adminBackup', 'iwantykc@csggroup.co.za',
    'platformMaster', 'techykc@csggroup.co.za'
  ),
  NOW()
)
ON CONFLICT (setting_key) DO UPDATE
SET setting_value = EXCLUDED.setting_value, updated_at = NOW();

INSERT INTO public.platform_settings (setting_key, setting_value, updated_at)
VALUES ('dispatch_email', to_jsonb('iwantykc@csggroup.co.za'::TEXT), NOW())
ON CONFLICT (setting_key) DO UPDATE
SET setting_value = EXCLUDED.setting_value, updated_at = NOW();

-- 2. Customers cannot read platform settings, so the app showed hard-coded
--    support addresses. This returns only the two addresses customers need.
CREATE OR REPLACE FUNCTION public.contact_emails()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'helpSupport', setting_value ->> 'helpSupport',
    'billingInvoices', setting_value ->> 'billingInvoices'
  )
  FROM public.platform_settings
  WHERE setting_key = 'email_routing_directory';
$$;
REVOKE ALL ON FUNCTION public.contact_emails() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_emails() TO authenticated, service_role;

-- 3. Orders from the earlier checkout were saved without a company. Link them
--    to the customer's company so company reports stay right if a customer
--    later moves company.
UPDATE public.orders o
SET company_id = p.company_id, updated_at = NOW()
FROM public.profiles p
WHERE o.user_id = p.id
  AND o.company_id IS NULL
  AND p.company_id IS NOT NULL;

-- 4. Remove paid orders that hold no meals (on 10 Nov 2026 only
--    ORD-2026-2418-KCO, a PayFast sandbox test from the old checkout).
--    Its rating, dispute and dispatch rows are removed with it; a complaint
--    that mentions it keeps the complaint and loses only the link.
DELETE FROM public.orders o
WHERE o.status NOT IN ('pending_payment', 'cancelled')
  AND NOT EXISTS (SELECT 1 FROM public.order_items i WHERE i.order_id = o.id);

-- 5. From now on the database refuses a paid order with no meals, and refuses
--    removing the last meal from a paid order. Checked when the transaction
--    commits, because checkout adds the order before its meals.
CREATE OR REPLACE FUNCTION public.ensure_paid_order_has_meals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status NOT IN ('pending_payment', 'cancelled')
     AND EXISTS (SELECT 1 FROM public.orders WHERE id = NEW.id)
     AND NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = NEW.id) THEN
    RAISE EXCEPTION 'Order % has no meals, so it cannot be paid or scheduled', NEW.order_number
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_order_keeps_meals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- When the whole order is deleted, its meals go with it; that is allowed.
  IF EXISTS (
       SELECT 1 FROM public.orders o
       WHERE o.id = OLD.order_id AND o.status NOT IN ('pending_payment', 'cancelled')
     )
     AND NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = OLD.order_id) THEN
    RAISE EXCEPTION 'The last meal cannot be removed from a paid order. Cancel the order instead.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS orders_need_meals ON public.orders;
CREATE CONSTRAINT TRIGGER orders_need_meals
  AFTER INSERT OR UPDATE OF status ON public.orders
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.ensure_paid_order_has_meals();

DROP TRIGGER IF EXISTS order_items_keep_meals ON public.order_items;
CREATE CONSTRAINT TRIGGER order_items_keep_meals
  AFTER DELETE OR UPDATE OF order_id ON public.order_items
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.ensure_order_keeps_meals();

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v12_admin_data_and_email_routing', 'Email routing, contact emails, order company links, no empty paid orders')
ON CONFLICT (version) DO NOTHING;

COMMIT;
