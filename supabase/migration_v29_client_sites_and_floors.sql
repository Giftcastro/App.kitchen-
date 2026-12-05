-- =====================================================================
-- YOUR KITCHEN CO. (YKC) - MIGRATION V29
-- Run in DataGrip as postgres, whole file selected, after v28. Safe to re-run.
-- Run supabase/audit/v29_preflight.sql first; afterwards v29_sites_tests.sql.
-- Deploy the updated daily-kitchen-manifest function and release the app
-- update with it.
--
-- 1. The real client companies and delivery addresses (from the client,
--    28 Nov 2026) replace the sample data:
--      Betway     JHB  34 Melrose Boulevard, Melrose Arch
--                      floors: 1st Floor Delivery, 3rd Floor Delivery
--                 PTA  Raging River Office Park, Block 3 Summit Place,
--                      221 Garsfontein Road, Pretoria
--      eCOGRA          North Tower, 160 Jan Smuts Avenue, Rosebank
--      TATA            TATA House, 39 Ferguson Road, Illovo
--      RCL Foods       15E Riley Road, Riley Road Office Park, Bedfordview
--    Customers already linked to a sample site are moved onto the real one.
-- 2. A floor must belong to the customer's own site (before, any floor of
--    the company was accepted, so a Pretoria customer could pick a
--    Melrose Arch floor).
-- 3. Each order keeps the site and full street address it was booked for
--    (orders.delivery_location_id, orders.delivery_address), set by the
--    database, never by the app. Delivery notes and invoices print it.
-- 4. admin_save_company_sites: admins edit a company's sites and floors in
--    one step. Customers can only choose among them; they cannot change
--    any company, site, address or floor (RLS: admins only, since v1/v8).
-- =====================================================================

BEGIN;

-- ============================================================================
-- 1. Columns
-- ============================================================================
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_location_id UUID
  REFERENCES public.delivery_locations(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_address TEXT;
ALTER TABLE public.dropoff_floors ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

-- ============================================================================
-- 2. Drop-off rules per site
-- ============================================================================

-- A drop-off is one of the site's floors. A site without floors has one drop-off: the site.
CREATE OR REPLACE FUNCTION public.is_valid_site_dropoff(p_location UUID, p_label TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.dropoff_floors f WHERE f.location_id = p_location)
      THEN EXISTS (SELECT 1 FROM public.dropoff_floors f WHERE f.location_id = p_location AND f.floor_label = p_label)
    ELSE EXISTS (SELECT 1 FROM public.delivery_locations l WHERE l.id = p_location AND l.location_name = p_label)
  END;
$$;

CREATE OR REPLACE FUNCTION public.site_default_dropoff(p_location UUID)
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT f.floor_label FROM public.dropoff_floors f WHERE f.location_id = p_location
     ORDER BY f.is_default DESC, f.sort_order, f.created_at LIMIT 1),
    (SELECT l.location_name FROM public.delivery_locations l WHERE l.id = p_location)
  );
$$;

REVOKE ALL ON FUNCTION public.is_valid_site_dropoff(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.site_default_dropoff(UUID) FROM PUBLIC, anon, authenticated;

-- Runs after trg_guard_profile_privileged_columns (triggers fire in name order). That guard
-- resolves the site from location_name; this one makes the floor match that site.
CREATE OR REPLACE FUNCTION public.guard_profile_dropoff_matches_site()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.current_user_is_admin()
     OR NEW.company_id IS NULL OR NEW.delivery_location_id IS NULL
     OR public.is_valid_site_dropoff(NEW.delivery_location_id, NEW.delivery_floor) THEN
    RETURN NEW;
  END IF;

  -- New site: start at that site's default drop-off.
  IF TG_OP = 'INSERT' OR NEW.delivery_location_id IS DISTINCT FROM OLD.delivery_location_id THEN
    NEW.delivery_floor := public.site_default_dropoff(NEW.delivery_location_id);
    RETURN NEW;
  END IF;

  IF NEW.delivery_floor IS DISTINCT FROM OLD.delivery_floor THEN
    RAISE EXCEPTION 'Choose one of the floors at your delivery site' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_profile_dropoff_matches_site() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_zz_profile_dropoff_matches_site ON public.profiles;
CREATE TRIGGER trg_zz_profile_dropoff_matches_site
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_dropoff_matches_site();

-- Every new order records its site and street address, and its floor must be at that site.
-- Applies to every way an order is created (PayFast and fully covered checkouts alike).
CREATE OR REPLACE FUNCTION public.set_order_delivery_point()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_company UUID;
  v_location UUID;
  v_floor TEXT;
BEGIN
  SELECT company_id, delivery_location_id, delivery_floor INTO v_company, v_location, v_floor
  FROM public.profiles WHERE id = NEW.user_id;

  IF v_company IS DISTINCT FROM NEW.company_id THEN
    v_location := NULL;
  END IF;
  IF v_location IS NULL AND NEW.company_id IS NOT NULL THEN
    v_location := public.company_location_id(NEW.company_id, NEW.company_location);
  END IF;

  NEW.delivery_location_id := v_location;
  NEW.delivery_address := NULL;
  IF v_location IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_valid_site_dropoff(v_location, NEW.delivery_floor) THEN
    NEW.delivery_floor := CASE
      WHEN public.is_valid_site_dropoff(v_location, v_floor) THEN v_floor
      ELSE public.site_default_dropoff(v_location) END;
  END IF;

  SELECT l.street_address INTO NEW.delivery_address
  FROM public.delivery_locations l WHERE l.id = v_location;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_order_delivery_point() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_set_order_delivery_point ON public.orders;
CREATE TRIGGER trg_set_order_delivery_point
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_order_delivery_point();

-- ============================================================================
-- 3. Saving a company's sites and floors
-- ============================================================================

-- p_sites: [{ "id": uuid or null, "locationName", "buildingName", "streetAddress", "city",
--             "floors": ["1st Floor Delivery", ...] }], first site first. The list is the
-- whole set: sites left out are removed, their customers move to the first site. Floors are
-- set exactly; the first is the default. An empty list means the site has no floor choice.
-- Customers at a site, and its open orders, follow the new name, address and floors.
-- Internal: called by admin_save_company_sites and by this migration only.
CREATE OR REPLACE FUNCTION public.apply_company_sites(p_company UUID, p_sites JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_site JSONB;
  v_id UUID;
  v_ids UUID[] := ARRAY[]::UUID[];
  v_name TEXT;
  v_building TEXT;
  v_street TEXT;
  v_city TEXT;
  v_floors TEXT[];
  v_i INT;
  v_first public.delivery_locations%ROWTYPE;
  v_moved INT := 0;
  v_today DATE := (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE;
BEGIN
  PERFORM 1 FROM public.companies WHERE id = p_company FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That company does not exist' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_sites) IS DISTINCT FROM 'array' OR jsonb_array_length(p_sites) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'A company needs between 1 and 20 delivery sites' USING ERRCODE = '22023';
  END IF;
  IF (SELECT COUNT(DISTINCT LOWER(TRIM(s ->> 'locationName'))) FROM jsonb_array_elements(p_sites) s)
     <> jsonb_array_length(p_sites) THEN
    RAISE EXCEPTION 'Each site needs its own name' USING ERRCODE = '22023';
  END IF;

  FOR v_site IN SELECT s FROM jsonb_array_elements(p_sites) WITH ORDINALITY AS t(s, n) ORDER BY n LOOP
    v_name := NULLIF(TRIM(v_site ->> 'locationName'), '');
    v_building := COALESCE(NULLIF(TRIM(v_site ->> 'buildingName'), ''), v_name);
    v_street := NULLIF(TRIM(v_site ->> 'streetAddress'), '');
    v_city := COALESCE(NULLIF(TRIM(v_site ->> 'city'), ''), 'Johannesburg');
    IF v_name IS NULL OR v_street IS NULL THEN
      RAISE EXCEPTION 'Every site needs a name and a street address' USING ERRCODE = '22023';
    END IF;
    IF LENGTH(v_name) > 80 OR LENGTH(v_building) > 120 OR LENGTH(v_street) > 240 OR LENGTH(v_city) > 60 THEN
      RAISE EXCEPTION 'A site name, building or address is too long' USING ERRCODE = '22023';
    END IF;

    IF v_site ? 'floors' AND jsonb_typeof(v_site -> 'floors') NOT IN ('array', 'null') THEN
      RAISE EXCEPTION 'Floors must be a list' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(array_agg(TRIM(x) ORDER BY o), ARRAY[]::TEXT[]) INTO v_floors
    FROM jsonb_array_elements_text(COALESCE(NULLIF(v_site -> 'floors', 'null'::jsonb), '[]'::jsonb)) WITH ORDINALITY AS f(x, o)
    WHERE TRIM(x) <> '';
    IF cardinality(v_floors) > 30 OR EXISTS (SELECT 1 FROM unnest(v_floors) f WHERE LENGTH(f) > 80) THEN
      RAISE EXCEPTION 'A site can have up to 30 floors of up to 80 characters' USING ERRCODE = '22023';
    END IF;
    IF (SELECT COUNT(DISTINCT LOWER(f)) FROM unnest(v_floors) f) <> cardinality(v_floors) THEN
      RAISE EXCEPTION 'Each floor at % needs its own name', v_name USING ERRCODE = '22023';
    END IF;

    v_id := NULLIF(v_site ->> 'id', '')::UUID;
    IF v_id IS NOT NULL THEN
      UPDATE public.delivery_locations
      SET location_name = v_name, building_name = v_building, street_address = v_street, city = v_city
      WHERE id = v_id AND company_id = p_company;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'That site does not belong to this company' USING ERRCODE = '42501';
      END IF;
    ELSE
      INSERT INTO public.delivery_locations (company_id, location_name, building_name, street_address, city, postal_code)
      VALUES (p_company, v_name, v_building, v_street, v_city, '')
      RETURNING id INTO v_id;
    END IF;
    IF v_id = ANY(v_ids) THEN
      RAISE EXCEPTION 'A site is listed twice' USING ERRCODE = '22023';
    END IF;
    v_ids := v_ids || v_id;

    DELETE FROM public.dropoff_floors WHERE location_id = v_id AND NOT (floor_label = ANY(v_floors));
    FOR v_i IN 1 .. cardinality(v_floors) LOOP
      UPDATE public.dropoff_floors SET is_default = (v_i = 1), sort_order = v_i
      WHERE location_id = v_id AND floor_label = v_floors[v_i];
      IF NOT FOUND THEN
        INSERT INTO public.dropoff_floors (location_id, floor_label, is_default, sort_order)
        VALUES (v_id, v_floors[v_i], v_i = 1, v_i);
      END IF;
    END LOOP;

    UPDATE public.profiles p SET
      location_name = v_name,
      building_name = v_building,
      delivery_floor = CASE WHEN public.is_valid_site_dropoff(v_id, p.delivery_floor)
                            THEN p.delivery_floor ELSE public.site_default_dropoff(v_id) END,
      updated_at = NOW()
    WHERE p.delivery_location_id = v_id AND p.role::TEXT = 'user';

    UPDATE public.orders o SET
      company_location = v_name,
      delivery_address = v_street,
      delivery_floor = CASE WHEN public.is_valid_site_dropoff(v_id, o.delivery_floor)
                            THEN o.delivery_floor ELSE public.site_default_dropoff(v_id) END
    WHERE o.delivery_location_id = v_id AND o.target_delivery_date >= v_today
      AND o.status::TEXT NOT IN ('cancelled', 'delivered', 'unfulfilled');
  END LOOP;

  SELECT * INTO v_first FROM public.delivery_locations WHERE id = v_ids[1];

  -- Customers on a removed site, or on none, go to the first site.
  UPDATE public.profiles p SET
    delivery_location_id = v_first.id,
    location_name = v_first.location_name,
    building_name = v_first.building_name,
    delivery_floor = public.site_default_dropoff(v_first.id),
    updated_at = NOW()
  WHERE p.company_id = p_company AND p.role::TEXT = 'user'
    AND (p.delivery_location_id IS NULL OR NOT (p.delivery_location_id = ANY(v_ids)));
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  -- Open orders keep the address they were booked with.
  DELETE FROM public.delivery_locations WHERE company_id = p_company AND NOT (id = ANY(v_ids));

  UPDATE public.companies SET street_address = v_first.street_address, city = v_first.city, updated_at = NOW()
  WHERE id = p_company;

  RETURN jsonb_build_object('siteIds', to_jsonb(v_ids), 'customersMoved', v_moved);
END;
$$;
REVOKE ALL ON FUNCTION public.apply_company_sites(UUID, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_company_sites(p_company UUID, p_sites JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'Only admins can change delivery sites and floors' USING ERRCODE = '42501';
  END IF;
  RETURN public.apply_company_sites(p_company, p_sites);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_save_company_sites(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_company_sites(UUID, JSONB) TO authenticated;

-- The sign-up list now carries each site's address and floors in order.
CREATE OR REPLACE FUNCTION public.signup_company_directory()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.current_user_company_id() IS NOT NULL
     OR NOT public.current_user_is_active() THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'slug', c.slug, 'street_address', c.street_address, 'is_active', c.is_active,
      'delivery_locations', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', l.id, 'location_name', l.location_name, 'building_name', l.building_name,
          'street_address', l.street_address, 'city', l.city, 'created_at', l.created_at,
          'dropoff_floors', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'floor_label', f.floor_label, 'is_default', f.is_default, 'sort_order', f.sort_order,
              'created_at', f.created_at
            ) ORDER BY f.sort_order, f.created_at)
            FROM public.dropoff_floors f WHERE f.location_id = l.id
          ), '[]'::jsonb)
        ) ORDER BY l.created_at)
        FROM public.delivery_locations l WHERE l.company_id = c.id
      ), '[]'::jsonb)
    ) ORDER BY c.name)
    FROM public.companies c WHERE c.is_active
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.signup_company_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.signup_company_directory() TO authenticated;

-- ============================================================================
-- 4. The real client companies and addresses
-- ============================================================================

-- Finds the company by name (one match only) and renames it, or adds it.
CREATE OR REPLACE FUNCTION pg_temp.v29_company(p_name TEXT, p_pattern TEXT, p_street TEXT, p_city TEXT)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_id UUID;
  v_matches INT;
  v_slug TEXT := TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(p_name), '[^a-z0-9]+', '-', 'g'));
BEGIN
  SELECT COUNT(*) INTO v_matches FROM public.companies WHERE name ILIKE p_pattern;
  IF v_matches > 1 THEN
    RAISE EXCEPTION 'More than one company matches "%" (%). Merge or rename them first: see audit/v29_preflight.sql',
      p_pattern, p_name;
  END IF;

  SELECT id INTO v_id FROM public.companies WHERE name ILIKE p_pattern;
  IF v_id IS NULL THEN
    -- No discount until an admin sets one (the column default would give 10%).
    INSERT INTO public.companies (name, slug, street_address, city, discount_type, discount_value, is_active)
    VALUES (p_name, CASE WHEN EXISTS (SELECT 1 FROM public.companies WHERE slug = v_slug) THEN NULL ELSE v_slug END,
            p_street, p_city, 'percentage', 0, TRUE)
    RETURNING id INTO v_id;
    RAISE NOTICE '% was added. Add its email domain in the Admin portal so its staff can register.', p_name;
  ELSE
    UPDATE public.companies SET name = p_name, updated_at = NOW() WHERE id = v_id AND name IS DISTINCT FROM p_name;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.company_domains WHERE company_id = v_id AND is_active) THEN
    RAISE NOTICE '% has no active email domain yet: nobody can register for it until one is added.', p_name;
  END IF;
  RETURN v_id;
END;
$$;

-- Links open orders to the customer's current site where they have none yet.
CREATE OR REPLACE FUNCTION pg_temp.v29_link_open_orders()
RETURNS VOID
LANGUAGE sql
AS $$
  UPDATE public.orders o SET
    delivery_location_id = l.id,
    delivery_address = l.street_address,
    company_location = l.location_name,
    delivery_floor = CASE WHEN public.is_valid_site_dropoff(l.id, o.delivery_floor)
                          THEN o.delivery_floor ELSE p.delivery_floor END
  FROM public.profiles p
  JOIN public.delivery_locations l ON l.id = p.delivery_location_id
  WHERE o.user_id = p.id AND o.company_id = p.company_id AND l.company_id = p.company_id
    AND o.delivery_location_id IS NULL
    AND o.target_delivery_date >= (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE
    AND o.status::TEXT NOT IN ('cancelled', 'delivered', 'unfulfilled');
$$;

DO $$
DECLARE
  v_company UUID;
  v_jhb UUID;
  v_pta UUID;
  v_site UUID;
BEGIN
  PERFORM pg_temp.v29_link_open_orders();

  -- Betway: two sites. A sample site that looks like Pretoria becomes PTA; the oldest other one JHB.
  v_company := pg_temp.v29_company('Betway', '%betway%', '34 Melrose Boulevard, Melrose Arch', 'Johannesburg');
  SELECT id INTO v_pta FROM public.delivery_locations
  WHERE company_id = v_company
    AND CONCAT_WS(' ', location_name, building_name, street_address, city) ~* '(pta|pretoria|garsfontein|raging river)'
  ORDER BY created_at LIMIT 1;
  SELECT id INTO v_jhb FROM public.delivery_locations
  WHERE company_id = v_company AND id IS DISTINCT FROM v_pta
  ORDER BY created_at LIMIT 1;
  PERFORM public.apply_company_sites(v_company, jsonb_build_array(
    jsonb_build_object('id', v_jhb, 'locationName', 'Betway JHB', 'buildingName', 'Melrose Arch',
      'streetAddress', '34 Melrose Boulevard, Melrose Arch', 'city', 'Johannesburg',
      'floors', jsonb_build_array('1st Floor Delivery', '3rd Floor Delivery')),
    jsonb_build_object('id', v_pta, 'locationName', 'Betway PTA', 'buildingName', 'Raging River Office Park',
      'streetAddress', 'Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria', 'city', 'Pretoria',
      'floors', '[]'::jsonb)
  ));

  v_company := pg_temp.v29_company('eCOGRA', '%ecogra%', 'North Tower, 160 Jan Smuts Avenue, Rosebank', 'Johannesburg');
  SELECT id INTO v_site FROM public.delivery_locations WHERE company_id = v_company ORDER BY created_at LIMIT 1;
  PERFORM public.apply_company_sites(v_company, jsonb_build_array(
    jsonb_build_object('id', v_site, 'locationName', 'eCOGRA Rosebank', 'buildingName', 'North Tower',
      'streetAddress', 'North Tower, 160 Jan Smuts Avenue, Rosebank', 'city', 'Johannesburg', 'floors', '[]'::jsonb)
  ));

  v_company := pg_temp.v29_company('TATA', 'tata%', 'TATA House, 39 Ferguson Road, Illovo', 'Johannesburg');
  SELECT id INTO v_site FROM public.delivery_locations WHERE company_id = v_company ORDER BY created_at LIMIT 1;
  PERFORM public.apply_company_sites(v_company, jsonb_build_array(
    jsonb_build_object('id', v_site, 'locationName', 'TATA Illovo', 'buildingName', 'TATA House',
      'streetAddress', 'TATA House, 39 Ferguson Road, Illovo', 'city', 'Johannesburg', 'floors', '[]'::jsonb)
  ));

  v_company := pg_temp.v29_company('RCL Foods', 'rcl%', '15E Riley Road, Riley Road Office Park, Bedfordview', 'Bedfordview');
  SELECT id INTO v_site FROM public.delivery_locations WHERE company_id = v_company ORDER BY created_at LIMIT 1;
  PERFORM public.apply_company_sites(v_company, jsonb_build_array(
    jsonb_build_object('id', v_site, 'locationName', 'RCL Bedfordview', 'buildingName', 'Riley Road Office Park',
      'streetAddress', '15E Riley Road, Riley Road Office Park, Bedfordview', 'city', 'Bedfordview', 'floors', '[]'::jsonb)
  ));

  -- Customers who were moved off a sample site: their open orders follow them.
  PERFORM pg_temp.v29_link_open_orders();
END$$;

-- Live updates: customers see floor changes without restarting the app.
DO $$
DECLARE
  t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['delivery_locations', 'dropoff_floors'] LOOP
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
VALUES ('v29_client_sites_and_floors',
        'Real client companies, sites and floors; floor must be at the customer''s site; orders keep their delivery address; admins edit sites and floors')
ON CONFLICT (version) DO NOTHING;

COMMIT;
