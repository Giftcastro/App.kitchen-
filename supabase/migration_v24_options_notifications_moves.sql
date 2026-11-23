-- YKC V24: dish options (such as the type of bread), messages about discounts, and moving a
-- customer to another company.
-- Requires v23. Safe to run more than once. Run the whole file at once, as postgres.
--
-- 1. Options. Admins build reusable option groups ("Bread", "Side", ...), each with its
--    choices and an optional extra price per choice, and attach groups to any Standard
--    Classics dish or Chef's Choice dish. A group can be required (the customer must pick)
--    and says how many choices may be picked.
--      option_groups       name, min_choices (0 = optional), max_choices, is_active
--      option_choices      group, name, price_delta, is_available, display_order
--      dish_option_groups  which groups a dish has (menu_items or cycle_dishes), in order
--    Checkout refuses a meal whose required groups are not answered, a choice that is not
--    on that dish or not available, and too many choices. Extra prices come from the
--    database. Each order line keeps what was chosen in order_items.selected_options, so the
--    kitchen sees it and later menu changes never alter past orders.
-- 2. Messages. When an admin gives, changes or removes a personal discount, that person gets
--    an in-app message (and a push, through v18). When a company's discount or meal subsidy
--    changes, everyone at that company gets one. Sent by the database, so none is missed.
-- 3. admin_move_customer(): an admin moves a customer to another company and one of its
--    delivery sites, for a wrong pick at sign-up or a change of employer. The account, its
--    orders and history stay. New orders use the new company's address and benefits; orders
--    already placed are delivered as booked. The customer is told in the app.
--    Staff accounts cannot change their own company: they stay at Your Kitchen Co, and the
--    app's "Simulate Company" is a preview that saves nothing.
--
-- Only admins change any of this. Kitchen staff can read options (they appear on kitchen
-- documents) but cannot change them.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.applied_migrations WHERE version = 'v23_meal_discounts') THEN
    RAISE EXCEPTION 'Run migration_v23_meal_discounts.sql before this file';
  END IF;
  IF to_regclass('public.broadcast_messages') IS NULL THEN
    RAISE EXCEPTION 'broadcast_messages is missing';
  END IF;
END$$;

-- ============================================================================
-- 1. Options
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.option_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  min_choices INT NOT NULL DEFAULT 1,
  max_choices INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT option_groups_name CHECK (LENGTH(TRIM(name)) BETWEEN 1 AND 60),
  CONSTRAINT option_groups_counts CHECK (min_choices >= 0 AND max_choices >= 1 AND min_choices <= max_choices AND max_choices <= 10)
);
CREATE UNIQUE INDEX IF NOT EXISTS option_groups_name_unique ON public.option_groups (LOWER(TRIM(name)));

CREATE TABLE IF NOT EXISTS public.option_choices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.option_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_delta NUMERIC(10, 2) NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT option_choices_name CHECK (LENGTH(TRIM(name)) BETWEEN 1 AND 60),
  CONSTRAINT option_choices_price CHECK (price_delta >= 0 AND price_delta <= 500)
);
CREATE UNIQUE INDEX IF NOT EXISTS option_choices_name_unique ON public.option_choices (group_id, LOWER(TRIM(name)));
CREATE INDEX IF NOT EXISTS option_choices_group ON public.option_choices (group_id);

CREATE TABLE IF NOT EXISTS public.dish_option_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id TEXT REFERENCES public.menu_items(id) ON DELETE CASCADE,
  cycle_dish_id UUID REFERENCES public.cycle_dishes(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.option_groups(id) ON DELETE CASCADE,
  display_order INT NOT NULL DEFAULT 0,
  CONSTRAINT dish_option_groups_one_dish CHECK ((menu_item_id IS NULL) <> (cycle_dish_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS dish_option_groups_menu_unique ON public.dish_option_groups (menu_item_id, group_id) WHERE menu_item_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dish_option_groups_cycle_unique ON public.dish_option_groups (cycle_dish_id, group_id) WHERE cycle_dish_id IS NOT NULL;

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS selected_options JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['option_groups', 'option_choices', 'dish_option_groups'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_read" ON public.%I', t, t);
    EXECUTE format('CREATE POLICY "%s_read" ON public.%I FOR SELECT TO authenticated USING (TRUE)', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_admin_write" ON public.%I', t, t);
    EXECUTE format('CREATE POLICY "%s_admin_write" ON public.%I FOR ALL TO authenticated
      USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()))', t, t);
  END LOOP;
END$$;

CREATE OR REPLACE FUNCTION public.tidy_option_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.name := REGEXP_REPLACE(TRIM(NEW.name), '\s+', ' ', 'g');
  IF TG_TABLE_NAME = 'option_groups' THEN
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_tidy_option_group ON public.option_groups;
CREATE TRIGGER trg_tidy_option_group BEFORE INSERT OR UPDATE ON public.option_groups
  FOR EACH ROW EXECUTE FUNCTION public.tidy_option_row();
DROP TRIGGER IF EXISTS trg_tidy_option_choice ON public.option_choices;
CREATE TRIGGER trg_tidy_option_choice BEFORE INSERT OR UPDATE ON public.option_choices
  FOR EACH ROW EXECUTE FUNCTION public.tidy_option_row();

-- Sets a dish's option groups in one step, in the order given. Admins only.
CREATE OR REPLACE FUNCTION public.admin_set_dish_option_groups(
  p_menu_item_id TEXT, p_cycle_dish_id UUID, p_group_ids UUID[]
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ids UUID[] := COALESCE(p_group_ids, ARRAY[]::UUID[]);
  i INT;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can change a dish''s options' USING ERRCODE = '42501';
  END IF;
  IF (p_menu_item_id IS NULL) = (p_cycle_dish_id IS NULL) THEN
    RAISE EXCEPTION 'Give either a menu item or a Chef''s Choice dish' USING ERRCODE = '22023';
  END IF;
  IF p_menu_item_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.menu_items WHERE id = p_menu_item_id) THEN
    RAISE EXCEPTION 'That dish does not exist' USING ERRCODE = '22023';
  END IF;
  IF p_cycle_dish_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cycle_dishes WHERE id = p_cycle_dish_id) THEN
    RAISE EXCEPTION 'That dish does not exist' USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_ids) > 10 THEN
    RAISE EXCEPTION 'A dish can have at most 10 option groups' USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_ids) <> (SELECT COUNT(DISTINCT x) FROM unnest(v_ids) x)
     OR EXISTS (SELECT 1 FROM unnest(v_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.option_groups g WHERE g.id = x)) THEN
    RAISE EXCEPTION 'Unknown or repeated option group' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.dish_option_groups
  WHERE (menu_item_id = p_menu_item_id OR cycle_dish_id = p_cycle_dish_id)
    AND NOT (group_id = ANY (v_ids));

  FOR i IN 1 .. cardinality(v_ids) LOOP
    UPDATE public.dish_option_groups SET display_order = i
    WHERE (menu_item_id = p_menu_item_id OR cycle_dish_id = p_cycle_dish_id) AND group_id = v_ids[i];
    IF NOT FOUND THEN
      INSERT INTO public.dish_option_groups (menu_item_id, cycle_dish_id, group_id, display_order)
      VALUES (p_menu_item_id, p_cycle_dish_id, v_ids[i], i);
    END IF;
  END LOOP;
  RETURN cardinality(v_ids);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_dish_option_groups(TEXT, UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_dish_option_groups(TEXT, UUID, UUID[]) TO authenticated;

-- Checkout. Patched in place, as v11, v17, v21 and v23 did. Fails loudly, changing nothing,
-- if the function no longer looks as expected.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure);
  v_new TEXT;
  m TEXT;
  m_decl TEXT := '  v_lines JSONB;';
  m_reset TEXT := '      v_selected := ''[]''::jsonb;';
  m_addons TEXT := '      -- Add-on prices always come from the category, never the client.';
  m_line TEXT := '''allergy_notes'', NULLIF(LEFT(TRIM(v_item ->> ''allergyNotes''), 500), '''')';
  m_cols TEXT := 'selected_add_ons, allergy_notes';
  m_select TEXT := 'COALESCE(l.selected_add_ons, ''[]''::jsonb), l.allergy_notes';
  m_record TEXT := 'selected_add_ons JSONB, allergy_notes TEXT';
BEGIN
  IF POSITION('dish_option_groups' IN v_def) > 0 THEN
    RETURN; -- Already applied.
  END IF;
  IF POSITION('personal_discounts' IN v_def) = 0 THEN
    RAISE EXCEPTION 'create_checkout does not have the v23 changes; run v23 first';
  END IF;

  FOREACH m IN ARRAY ARRAY[m_decl, m_reset, m_addons, m_line, m_cols, m_select, m_record] LOOP
    IF (LENGTH(v_def) - LENGTH(REPLACE(v_def, m, ''))) / LENGTH(m) <> 1 THEN
      RAISE EXCEPTION 'create_checkout has changed (marker "%"); update migration v24', m;
    END IF;
  END LOOP;
  v_new := v_def;

  v_new := REPLACE(v_new, m_decl, m_decl || E'
  v_options JSONB;
  v_options_price NUMERIC;
  v_choice_ids TEXT[];
  v_group RECORD;');
  v_new := REPLACE(v_new, m_reset, m_reset || E'\n      v_options := ''[]''::jsonb;');

  v_new := REPLACE(v_new, m_addons, $opt$      -- Options (v24): the customer's choices, such as the type of bread. Required groups
      -- must be answered; every choice must be on this dish and available. Extra prices
      -- come from the database. v_item_id is the menu item (NULL for Chef's Choice) and
      -- v_cycle_dish the Chef's Choice dish (NULL for a menu item).
      IF jsonb_typeof(COALESCE(v_item -> 'options', '[]'::jsonb)) <> 'array'
         OR jsonb_array_length(COALESCE(v_item -> 'options', '[]'::jsonb)) > 30 THEN
        RAISE EXCEPTION 'Invalid options' USING ERRCODE = '22023';
      END IF;
      v_choice_ids := ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item -> 'options', '[]'::jsonb)));
      IF cardinality(v_choice_ids) <> (SELECT COUNT(DISTINCT x) FROM unnest(v_choice_ids) x) THEN
        RAISE EXCEPTION 'Invalid options' USING ERRCODE = '22023';
      END IF;
      IF EXISTS (
        SELECT 1 FROM unnest(v_choice_ids) x
        WHERE NOT EXISTS (
          SELECT 1 FROM public.option_choices ch
          JOIN public.option_groups g ON g.id = ch.group_id AND g.is_active
          JOIN public.dish_option_groups dg ON dg.group_id = g.id
           AND (dg.menu_item_id = v_item_id OR dg.cycle_dish_id = v_cycle_dish)
          WHERE ch.id::TEXT = x AND ch.is_available
        )
      ) THEN
        RAISE EXCEPTION 'A choice for % is no longer available. Please choose again.', v_name USING ERRCODE = '22023';
      END IF;
      FOR v_group IN
        SELECT g.name, g.min_choices, g.max_choices,
               (SELECT COUNT(*) FROM unnest(v_choice_ids) x
                JOIN public.option_choices ch ON ch.id::TEXT = x WHERE ch.group_id = g.id) AS picked
        FROM public.dish_option_groups dg
        JOIN public.option_groups g ON g.id = dg.group_id AND g.is_active
        WHERE dg.menu_item_id = v_item_id OR dg.cycle_dish_id = v_cycle_dish
      LOOP
        IF v_group.picked < v_group.min_choices THEN
          RAISE EXCEPTION 'Choose % for %', LOWER(v_group.name), v_name USING ERRCODE = '22023';
        END IF;
        IF v_group.picked > v_group.max_choices THEN
          RAISE EXCEPTION 'Too many % choices for %', LOWER(v_group.name), v_name USING ERRCODE = '22023';
        END IF;
      END LOOP;
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'groupId', g.id, 'group', g.name, 'choiceId', ch.id, 'choice', ch.name, 'price', ch.price_delta)
               ORDER BY dg.display_order, g.name, ch.display_order, ch.name), '[]'::jsonb),
             COALESCE(SUM(ch.price_delta), 0)
        INTO v_options, v_options_price
      FROM unnest(v_choice_ids) x
      JOIN public.option_choices ch ON ch.id::TEXT = x
      JOIN public.option_groups g ON g.id = ch.group_id
      JOIN public.dish_option_groups dg ON dg.group_id = g.id
       AND (dg.menu_item_id = v_item_id OR dg.cycle_dish_id = v_cycle_dish);
      v_unit := v_unit + v_options_price;

$opt$ || m_addons);

  v_new := REPLACE(v_new, m_line, m_line || E',\n        ''selected_options'', v_options');
  v_new := REPLACE(v_new, m_cols, m_cols || ', selected_options');
  v_new := REPLACE(v_new, m_select, m_select || ', COALESCE(l.selected_options, ''[]''::jsonb)');
  v_new := REPLACE(v_new, m_record, m_record || ', selected_options JSONB');

  EXECUTE v_new;
END$$;

-- ============================================================================
-- 2. Messages about discounts
-- ============================================================================
CREATE OR REPLACE FUNCTION public.format_discount_text(p_type TEXT, p_value NUMERIC)
RETURNS TEXT
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE WHEN p_type = 'fixed_zar'
    THEN 'R' || CASE WHEN p_value = TRUNC(p_value) THEN TRUNC(p_value)::TEXT ELSE TO_CHAR(p_value, 'FM999990.00') END
    ELSE CASE WHEN p_value = TRUNC(p_value) THEN TRUNC(p_value)::TEXT ELSE TRIM(TRAILING '0' FROM p_value::TEXT) END || '%'
  END;
$$;

CREATE OR REPLACE FUNCTION public.personal_audience(p_user UUID)
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT 'User: ' || COALESCE(NULLIF(TRIM(p.full_name), ''), 'Customer') || ' (' || LOWER(p.email) || ')'
  FROM public.profiles p WHERE p.id = p_user AND p.email IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.personal_audience(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_personal_discount()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
  v_audience TEXT := public.personal_audience(v_user);
  v_title TEXT;
  v_body TEXT;
BEGIN
  IF v_audience IS NULL THEN
    RETURN NULL; -- The account is gone; nobody to tell.
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.discount_type = OLD.discount_type AND NEW.discount_value = OLD.discount_value THEN
    RETURN NULL; -- Only the admin's note changed.
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_title := 'Your personal meal discount has ended';
    v_body := 'Your extra personal discount has been removed. Your company''s meal benefits still apply to new orders.';
  ELSE
    v_title := CASE WHEN TG_OP = 'INSERT' THEN 'You have a personal meal discount' ELSE 'Your personal meal discount has changed' END;
    v_body := 'You now get an extra ' || public.format_discount_text(NEW.discount_type, NEW.discount_value)
      || ' off the meals in each order, on top of your company''s meal benefits. It applies automatically to new orders at checkout; orders already paid keep their price.';
  END IF;

  INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count)
  VALUES (v_title, v_body, v_audience, TRUE, 1);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_personal_discount() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_personal_discount ON public.personal_discounts;
CREATE TRIGGER trg_notify_personal_discount
  AFTER INSERT OR UPDATE OR DELETE ON public.personal_discounts
  FOR EACH ROW EXECUTE FUNCTION public.notify_personal_discount();

-- Company discount or meal subsidy changed: everyone at the company is told.
CREATE OR REPLACE FUNCTION public.notify_company_benefits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_parts TEXT[] := ARRAY[]::TEXT[];
  v_value NUMERIC := COALESCE(NEW.discount_value, 0);
  v_subsidy NUMERIC := COALESCE(NEW.meal_subsidy_amount, 0);
BEGIN
  IF NEW.discount_type::TEXT IS NOT DISTINCT FROM OLD.discount_type::TEXT
     AND NEW.discount_value IS NOT DISTINCT FROM OLD.discount_value
     AND NEW.meal_subsidy_amount IS NOT DISTINCT FROM OLD.meal_subsidy_amount THEN
    RETURN NULL;
  END IF;
  IF v_value > 0 THEN
    v_parts := v_parts || (public.format_discount_text(NEW.discount_type::TEXT, v_value) || ' off the meals in each order');
  END IF;
  IF v_subsidy > 0 THEN
    v_parts := v_parts || ('a meal subsidy of ' || public.format_discount_text('fixed_zar', v_subsidy) || ' towards the meals in each order');
  END IF;

  INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count)
  VALUES (
    'Your meal benefits have changed',
    NEW.name || ' now has '
      || CASE WHEN cardinality(v_parts) = 0 THEN 'no company meal discount or subsidy' ELSE array_to_string(v_parts, ' and ') END
      || '. It applies automatically to new orders at checkout; orders already paid keep their price.',
    NEW.name, TRUE,
    (SELECT COUNT(*) FROM public.profiles p WHERE p.company_id = NEW.id AND p.role::TEXT = 'user')
  );
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_company_benefits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_company_benefits ON public.companies;
CREATE TRIGGER trg_notify_company_benefits
  AFTER UPDATE OF discount_type, discount_value, meal_subsidy_amount ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.notify_company_benefits();

-- ============================================================================
-- 3. Moving a customer to another company
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_move_customer(p_user UUID, p_company UUID, p_location UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_company public.companies%ROWTYPE;
  v_location JSONB;
  v_floor TEXT;
  v_today DATE := (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE;
  v_open_orders INT;
  v_audience TEXT;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can move a customer to another company' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That customer does not exist' USING ERRCODE = '22023';
  END IF;
  IF v_profile.role::TEXT <> 'user' THEN
    RAISE EXCEPTION 'Only customers can be moved between companies' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_company FROM public.companies WHERE id = p_company;
  IF NOT FOUND OR NOT v_company.is_active THEN
    RAISE EXCEPTION 'Choose an active company' USING ERRCODE = '22023';
  END IF;

  SELECT to_jsonb(l) INTO v_location FROM public.delivery_locations l
  WHERE l.id = p_location AND l.company_id = p_company
    AND COALESCE((to_jsonb(l) ->> 'is_active')::BOOLEAN, TRUE);
  IF v_location IS NULL THEN
    RAISE EXCEPTION 'Choose one of %''s delivery sites', v_company.name USING ERRCODE = '22023';
  END IF;

  IF v_profile.company_id = p_company AND v_profile.delivery_location_id = p_location THEN
    RAISE EXCEPTION 'This customer is already at that company and site' USING ERRCODE = '22023';
  END IF;

  SELECT f.floor_label INTO v_floor FROM public.dropoff_floors f
  WHERE f.location_id = p_location
  ORDER BY f.is_default DESC, f.created_at
  LIMIT 1;

  UPDATE public.profiles SET
    company_id = p_company,
    delivery_location_id = p_location,
    location_name = v_location ->> 'location_name',
    building_name = v_location ->> 'building_name',
    delivery_floor = COALESCE(v_floor, v_location ->> 'location_name'),
    updated_at = NOW()
  WHERE id = p_user;

  -- Orders already placed are delivered as booked, to the old site.
  SELECT COUNT(*) INTO v_open_orders FROM public.orders
  WHERE user_id = p_user AND target_delivery_date >= v_today
    AND status::TEXT NOT IN ('pending_payment', 'cancelled', 'delivered', 'unfulfilled');

  v_audience := public.personal_audience(p_user);
  IF v_audience IS NOT NULL THEN
    INSERT INTO public.broadcast_messages (title, message, target_audience, is_active, recipient_count)
    VALUES (
      'Your company has been updated',
      'An admin has moved your account to ' || v_company.name || ', delivering to ' || (v_location ->> 'location_name')
        || '. New orders use this company''s address and meal benefits.'
        || CASE WHEN v_open_orders > 0
             THEN ' Orders you had already placed (' || v_open_orders || ') are delivered as booked.'
             ELSE '' END,
      v_audience, TRUE, 1
    );
  END IF;

  RETURN jsonb_build_object(
    'companyName', v_company.name,
    'locationName', v_location ->> 'location_name',
    'deliveryFloor', COALESCE(v_floor, v_location ->> 'location_name'),
    'ordersStillBooked', v_open_orders
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_move_customer(UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_move_customer(UUID, UUID, UUID) TO authenticated;

-- Kitchen staff and admins belong to Your Kitchen Co. "Simulate Company" in the app is a
-- preview only; nobody on staff can point their own account at a client company.
CREATE OR REPLACE FUNCTION public.guard_staff_own_company()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.id = auth.uid()
     AND OLD.role::TEXT IN ('admin', 'chef')
     AND (NEW.company_id IS DISTINCT FROM OLD.company_id
          OR NEW.delivery_location_id IS DISTINCT FROM OLD.delivery_location_id
          OR NEW.location_name IS DISTINCT FROM OLD.location_name) THEN
    RAISE EXCEPTION 'Staff accounts stay at Your Kitchen Co. Use Simulate Company to preview a client company.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_staff_own_company ON public.profiles;
CREATE TRIGGER trg_guard_staff_own_company
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_staff_own_company();

-- ============================================================================
-- 4. Live updates and record
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['option_groups', 'option_choices', 'dish_option_groups'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END$$;

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v24_options_notifications_moves',
        'Dish options (required choices such as bread), messages when discounts change, admins move a customer to another company')
ON CONFLICT (version) DO NOTHING;

COMMIT;
