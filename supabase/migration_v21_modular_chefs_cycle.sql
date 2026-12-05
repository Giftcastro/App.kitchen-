-- YKC V21: a fully editable Chef's Choice cycle, editable dietary tags, and the rule that a
-- cycle week is locked once its Monday has appeared in the customer calendar.
-- Requires v7 and v17. Safe to run more than once. Run the whole file at once, as postgres.
--
-- 1.  public_holidays: the same list as src/data/holidays.ts, so the server knows which days
--     customers see as closed. A test checks the two lists match.
-- 2.  customer_order_horizon(): the last delivery day customers can see and order, exactly as
--     the app's date picker works it out (the first 10 open days among the next 14 weekdays).
-- 3.  dietary_tags: Halaal, Vegetarian and so on become an editable list. Renaming or deleting
--     a tag updates every dish that has it; a dish can only carry tags from the list.
-- 4.  cycle_weeks: any number of weeks, added, removed and reordered by admins.
--     cycle_dishes: the Chef's Choice dish library, each with its own prices and details.
--     cycle_day_dishes: which dishes are served on which week, day and category.
-- 5.  The rotation follows the weeks in their current order (not a fixed 8).
-- 6.  Locks. A week is locked once any Monday it runs on is within the customer calendar:
--       - its dishes per day cannot be added, removed or moved (database trigger);
--       - it cannot be removed;
--       - removing, reordering or adding weeks, or choosing the next week, only changes the
--         rotation from the first Monday customers cannot see yet. Every visible Monday is
--         pinned to the week customers were shown before the change is made;
--       - any of those structural changes is refused while an order exists for a date on or
--         after that first unseen Monday.
--     Dish details (name, prices, description, tags, sold out, deleted) stay editable at any
--     time. Orders already placed keep their own copy of the name and price.
-- 7.  Checkout prices a Chef's Choice dish from its own row, checks it is served on the
--     delivery date's week and weekday, and refuses dates beyond the customer calendar.
--     Order lines record which cycle dish was ordered (order_items.cycle_dish_id).
-- 8.  The old cycle_day_plans table is copied into the new tables at R85 per dish (the price on the 19 Nov menu) and made
--     read-only. It is kept so the copy can be checked; it is no longer used by the app.
--
-- Only admins change any of this. Kitchen staff (chef role) can read it.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.cycle_schedule') IS NULL
     OR to_regprocedure('public.cycle_week_for_date(date)') IS NULL THEN
    RAISE EXCEPTION 'Run migration_v17_cycle_ratings_and_cleanup.sql before this file';
  END IF;
END$$;

-- ============================================================================
-- 1. Public holidays (mirrors src/data/holidays.ts)
-- ============================================================================
-- Production already has this table from schema v1 (the order guard in v11 reads it). Created
-- here only for a fresh database, with the same columns; existing rows and columns are kept.
CREATE TABLE IF NOT EXISTS public.public_holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  year INT NOT NULL,
  is_statutory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_holidays_select" ON public.public_holidays;
CREATE POLICY "public_holidays_select" ON public.public_holidays FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "public_holidays_admin_write" ON public.public_holidays;
CREATE POLICY "public_holidays_admin_write" ON public.public_holidays FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.public_holidays (holiday_date, name, year)
SELECT d::DATE, n, EXTRACT(YEAR FROM d::DATE)::INT FROM (VALUES
  ('2025-01-01', 'New Year''s Day'),
  ('2025-03-21', 'Human Rights Day'),
  ('2025-04-18', 'Good Friday'),
  ('2025-04-21', 'Family Day'),
  ('2025-04-27', 'Freedom Day'),
  ('2025-04-28', 'Freedom Day (Observed)'),
  ('2025-05-01', 'Workers'' Day'),
  ('2025-06-16', 'Youth Day'),
  ('2025-08-09', 'National Women''s Day'),
  ('2025-09-24', 'Heritage Day'),
  ('2025-12-16', 'Day of Reconciliation'),
  ('2025-12-25', 'Christmas Day'),
  ('2025-12-26', 'Day of Goodwill'),
  ('2026-01-01', 'New Year''s Day'),
  ('2026-03-21', 'Human Rights Day'),
  ('2026-04-03', 'Good Friday'),
  ('2026-04-06', 'Family Day'),
  ('2026-04-27', 'Freedom Day'),
  ('2026-05-01', 'Workers'' Day'),
  ('2026-06-16', 'Youth Day'),
  ('2026-08-09', 'National Women''s Day'),
  ('2026-08-10', 'National Women''s Day (Observed)'),
  ('2026-09-24', 'Heritage Day'),
  ('2026-12-16', 'Day of Reconciliation'),
  ('2026-12-25', 'Christmas Day'),
  ('2026-12-26', 'Day of Goodwill'),
  ('2027-01-01', 'New Year''s Day'),
  ('2027-03-21', 'Human Rights Day'),
  ('2027-03-22', 'Human Rights Day (Observed)'),
  ('2027-03-26', 'Good Friday'),
  ('2027-03-29', 'Family Day'),
  ('2027-04-27', 'Freedom Day'),
  ('2027-05-01', 'Workers'' Day'),
  ('2027-06-16', 'Youth Day'),
  ('2027-08-09', 'National Women''s Day'),
  ('2027-09-24', 'Heritage Day'),
  ('2027-12-16', 'Day of Reconciliation'),
  ('2027-12-25', 'Christmas Day'),
  ('2027-12-26', 'Day of Goodwill'),
  ('2027-12-27', 'Day of Goodwill (Observed)')
) AS h(d, n)
ON CONFLICT (holiday_date) DO UPDATE SET name = EXCLUDED.name;

-- ============================================================================
-- 2. The customer calendar horizon (mirrors customerOrderHorizon in src/utils/sastTime.ts)
-- ============================================================================
-- The app lists the next 14 weekdays from tomorrow and offers the first 10 that are open
-- (cutoff not passed, not a public holiday). The last of those is the furthest day a
-- customer can see. Nothing later can be ordered.
CREATE OR REPLACE FUNCTION public.customer_order_horizon(
  p_now TIMESTAMP DEFAULT (NOW() AT TIME ZONE 'Africa/Johannesburg')
)
RETURNS DATE
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_day DATE := p_now::DATE;
  v_listed INT := 0;
  v_open INT := 0;
  v_last DATE;
BEGIN
  WHILE v_listed < 14 LOOP
    v_day := v_day + 1;
    CONTINUE WHEN EXTRACT(ISODOW FROM v_day) > 5;
    v_listed := v_listed + 1;
    IF p_now < public.order_cutoff_for(v_day)
       AND NOT EXISTS (SELECT 1 FROM public.public_holidays h WHERE h.holiday_date = v_day) THEN
      v_open := v_open + 1;
      v_last := v_day;
      EXIT WHEN v_open = 10;
    END IF;
  END LOOP;
  RETURN COALESCE(v_last, p_now::DATE);
END;
$$;
GRANT EXECUTE ON FUNCTION public.customer_order_horizon(TIMESTAMP) TO anon, authenticated;

-- The first Monday customers cannot see yet: the earliest a structural change can apply.
CREATE OR REPLACE FUNCTION public.cycle_first_editable_monday()
RETURNS DATE
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT (DATE_TRUNC('week', public.customer_order_horizon())::DATE + 7);
$$;
GRANT EXECUTE ON FUNCTION public.cycle_first_editable_monday() TO anon, authenticated;

-- ============================================================================
-- 3. Dietary tags
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.dietary_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (name = TRIM(name) AND char_length(name) BETWEEN 1 AND 40),
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS dietary_tags_name_unique ON public.dietary_tags (LOWER(name));
ALTER TABLE public.dietary_tags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dietary_tags_select" ON public.dietary_tags;
CREATE POLICY "dietary_tags_select" ON public.dietary_tags FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "dietary_tags_admin_write" ON public.dietary_tags;
CREATE POLICY "dietary_tags_admin_write" ON public.dietary_tags FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- The tags the app has used so far, then any other tag already on a dish.
INSERT INTO public.dietary_tags (name, display_order)
SELECT t.name, t.ord FROM (VALUES
  ('Halaal', 1), ('Vegetarian', 2), ('Vegan', 3), ('Gluten-Free', 4), ('Dairy-Free', 5),
  ('Low Carb', 6), ('Nut-Free', 7), ('High-Protein', 8)
) AS t(name, ord)
WHERE NOT EXISTS (SELECT 1 FROM public.dietary_tags d WHERE LOWER(d.name) = LOWER(t.name));

INSERT INTO public.dietary_tags (name, display_order)
SELECT DISTINCT TRIM(tag), 100
FROM public.menu_items, UNNEST(COALESCE(dietary_tags, '{}')) AS tag
WHERE TRIM(tag) <> ''
  AND char_length(TRIM(tag)) <= 40
  AND NOT EXISTS (SELECT 1 FROM public.dietary_tags d WHERE LOWER(d.name) = LOWER(TRIM(tag)));

-- ============================================================================
-- 4. Cycle weeks, dishes and day placements
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cycle_weeks (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  position INT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(TRIM(title)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  removed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.cycle_weeks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cycle_weeks_select" ON public.cycle_weeks;
CREATE POLICY "cycle_weeks_select" ON public.cycle_weeks FOR SELECT USING (TRUE);
-- No write policies: weeks change only through the admin_* functions below.
REVOKE INSERT, UPDATE, DELETE ON public.cycle_weeks FROM anon, authenticated;

-- The existing weeks keep their numbers, so existing schedule rows still point at them.
INSERT INTO public.cycle_weeks (id, position, title, description)
SELECT r.week_number, r.week_number,
       COALESCE(NULLIF(TRIM(r.title), ''), 'Week ' || r.week_number),
       LEFT(COALESCE(r.description, ''), 300)
FROM (SELECT DISTINCT ON (week_number) * FROM public.cycle_rotations ORDER BY week_number, created_at) r
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.cycle_weeks (id, position, title)
SELECT n, n, 'Week ' || n FROM generate_series(1, 8) n
ON CONFLICT (id) DO NOTHING;
SELECT setval(pg_get_serial_sequence('public.cycle_weeks', 'id'),
              (SELECT MAX(id) FROM public.cycle_weeks));

ALTER TABLE public.cycle_schedule DROP CONSTRAINT IF EXISTS cycle_schedule_week_number_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cycle_schedule_week_fk') THEN
    ALTER TABLE public.cycle_schedule
      ADD CONSTRAINT cycle_schedule_week_fk FOREIGN KEY (week_number) REFERENCES public.cycle_weeks(id);
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS public.cycle_dishes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(TRIM(name)) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  ingredients TEXT NOT NULL DEFAULT '' CHECK (char_length(ingredients) <= 1000),
  dietary_tags TEXT[] NOT NULL DEFAULT '{}',
  price_regular NUMERIC(10,2) NOT NULL CHECK (price_regular > 0 AND price_regular <= 10000),
  price_large NUMERIC(10,2) CHECK (price_large IS NULL OR (price_large > 0 AND price_large <= 10000)),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.cycle_dishes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cycle_dishes_select" ON public.cycle_dishes;
CREATE POLICY "cycle_dishes_select" ON public.cycle_dishes FOR SELECT
  USING (NOT is_deleted OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "cycle_dishes_admin_insert" ON public.cycle_dishes;
CREATE POLICY "cycle_dishes_admin_insert" ON public.cycle_dishes FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "cycle_dishes_admin_update" ON public.cycle_dishes;
CREATE POLICY "cycle_dishes_admin_update" ON public.cycle_dishes FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
-- Dishes are never hard-deleted (is_deleted instead), so reports keep their history.
REVOKE DELETE ON public.cycle_dishes FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.cycle_day_dishes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id INT NOT NULL REFERENCES public.cycle_weeks(id),
  day_name TEXT NOT NULL CHECK (day_name IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')),
  category_id TEXT NOT NULL REFERENCES public.menu_categories(id),
  dish_id UUID NOT NULL REFERENCES public.cycle_dishes(id),
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (week_id, day_name, category_id, dish_id)
);
CREATE INDEX IF NOT EXISTS idx_cycle_day_dishes_week_day ON public.cycle_day_dishes (week_id, day_name);
ALTER TABLE public.cycle_day_dishes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cycle_day_dishes_select" ON public.cycle_day_dishes;
CREATE POLICY "cycle_day_dishes_select" ON public.cycle_day_dishes FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "cycle_day_dishes_admin_write" ON public.cycle_day_dishes;
CREATE POLICY "cycle_day_dishes_admin_write" ON public.cycle_day_dishes FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS cycle_dish_id UUID
  REFERENCES public.cycle_dishes(id) ON DELETE SET NULL;

-- updated_at on every change.
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_cycle_dishes_touch ON public.cycle_dishes;
CREATE TRIGGER trg_cycle_dishes_touch BEFORE UPDATE ON public.cycle_dishes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_cycle_weeks_touch ON public.cycle_weeks;
CREATE TRIGGER trg_cycle_weeks_touch BEFORE UPDATE ON public.cycle_weeks
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS trg_dietary_tags_touch ON public.dietary_tags;
CREATE TRIGGER trg_dietary_tags_touch BEFORE UPDATE ON public.dietary_tags
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================================
-- 5. Which week a date falls in (mirrors cycleWeekForDate in src/utils/cycleWeek.ts)
-- ============================================================================
-- The latest schedule row on or before the date's Monday is the anchor. A row for that exact
-- Monday is the answer. Otherwise count whole weeks on from the anchor through the active
-- weeks in their current order. A removed anchor week counts as sitting just before the next
-- active week. Returns a cycle_weeks.id, or NULL when there are no active weeks.
CREATE OR REPLACE FUNCTION public.cycle_week_for_date(p_date DATE)
RETURNS INT
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_monday DATE := DATE_TRUNC('week', p_date)::DATE;
  v_anchor_on DATE;
  v_anchor INT;
  v_anchor_pos INT;
  v_anchor_active BOOLEAN;
  v_count INT;
  v_rank INT;
  v_weeks INT;
  v_index INT;
BEGIN
  SELECT s.starts_on, s.week_number INTO v_anchor_on, v_anchor
  FROM public.cycle_schedule s
  ORDER BY (s.starts_on <= v_monday) DESC,
           CASE WHEN s.starts_on <= v_monday THEN s.starts_on END DESC,
           s.starts_on ASC
  LIMIT 1;

  SELECT COUNT(*) INTO v_count FROM public.cycle_weeks WHERE is_active;

  IF v_anchor IS NULL THEN
    RETURN (SELECT id FROM public.cycle_weeks WHERE is_active ORDER BY position, id LIMIT 1);
  END IF;
  IF v_anchor_on = v_monday OR v_count = 0 THEN
    RETURN v_anchor;
  END IF;

  SELECT position, is_active INTO v_anchor_pos, v_anchor_active FROM public.cycle_weeks WHERE id = v_anchor;
  SELECT COUNT(*) INTO v_rank FROM public.cycle_weeks
  WHERE is_active AND (position, id) < (v_anchor_pos, v_anchor);

  v_weeks := (v_monday - v_anchor_on) / 7;
  v_index := v_rank + v_weeks - CASE WHEN NOT v_anchor_active AND v_weeks > 0 THEN 1 ELSE 0 END;
  v_index := ((v_index % v_count) + v_count) % v_count;

  RETURN (SELECT id FROM public.cycle_weeks WHERE is_active ORDER BY position, id OFFSET v_index LIMIT 1);
END;
$$;
GRANT EXECUTE ON FUNCTION public.cycle_week_for_date(DATE) TO anon, authenticated;

-- True while the week runs on a Monday customers can already see (this week included).
CREATE OR REPLACE FUNCTION public.cycle_week_is_locked(p_week INT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM generate_series(
      DATE_TRUNC('week', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE)::DATE,
      DATE_TRUNC('week', public.customer_order_horizon())::DATE,
      INTERVAL '7 days'
    ) AS m
    WHERE public.cycle_week_for_date(m::DATE) = p_week
  );
$$;
GRANT EXECUTE ON FUNCTION public.cycle_week_is_locked(INT) TO authenticated;

-- ============================================================================
-- 6a. Copy the old plan into the new tables (only the first time)
-- ============================================================================
-- The five existing sections become Chef's Choice categories if they are not there yet.
INSERT INTO public.menu_categories (id, name, slug, menu_type, hero_image_url, display_order, is_active)
VALUES
  ('cat_chefs_main', 'MAIN MEAL OF THE DAY', 'chefs-main', 'chefs_choice',
   'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80', 1, TRUE),
  ('cat_chefs_veg', 'VEGETARIAN MEAL OF THE DAY', 'chefs-veg', 'chefs_choice',
   'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80', 2, TRUE),
  ('cat_chefs_healthy', 'HEALTHY MEAL OF THE DAY', 'chefs-healthy', 'chefs_choice',
   'https://images.unsplash.com/photo-1547496502-affa22d38842?w=1200&auto=format&fit=crop&q=80', 3, TRUE),
  ('cat_chefs_curry', 'CURRY OF THE DAY', 'chefs-curry', 'chefs_choice',
   'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=1200&auto=format&fit=crop&q=80', 4, TRUE),
  ('cat_chefs_sandwich', 'GOURMET SANDWICH OF THE DAY', 'chefs-sandwich', 'chefs_choice',
   'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=1200&auto=format&fit=crop&q=80', 5, TRUE)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.cycle_dishes) THEN
    CREATE TEMP TABLE v21_slots ON COMMIT DROP AS
    SELECT p.week_number, p.day_name, s.category_id, TRIM(s.dish) AS dish, s.ingredients, s.tags, s.ord
    FROM public.cycle_day_plans p
    CROSS JOIN LATERAL (VALUES
      ('cat_chefs_main', p.main_meal, 'Chef''s daily prepared ingredients, fresh seasonings & garnishes', ARRAY['Halaal'], 1),
      ('cat_chefs_veg', p.vegetarian_meal, 'Farm-fresh vegetables, pulses, cheeses & herbs', ARRAY['Vegetarian'], 2),
      ('cat_chefs_healthy', p.healthy_meal, 'Lean proteins, whole grains, steamed greens & superfoods', ARRAY['Low Carb', 'Gluten-Free'], 3),
      ('cat_chefs_curry', p.curry_of_the_day, 'Slow-simmered spices, aromatic curry gravy, steamed rice & traditional sambals', ARRAY['Halaal'], 4),
      ('cat_chefs_sandwich', p.gourmet_sandwich, 'Artisan freshly baked bread, premium fillings, gourmet relishes & crisp greens', ARRAY[]::TEXT[], 5)
    ) AS s(category_id, dish, ingredients, tags, ord)
    WHERE TRIM(COALESCE(s.dish, '')) <> ''
      AND p.week_number IN (SELECT id FROM public.cycle_weeks);

    -- One library dish per distinct name and section, so a dish repeated across weeks is
    -- edited once.
    CREATE TEMP TABLE v21_dishes ON COMMIT DROP AS
    SELECT gen_random_uuid() AS id, category_id, dish,
           MIN(ingredients) AS ingredients, MIN(tags::TEXT)::TEXT[] AS tags
    FROM v21_slots GROUP BY category_id, dish;

    INSERT INTO public.cycle_dishes (id, name, ingredients, dietary_tags, price_regular)
    SELECT id, LEFT(dish, 120), ingredients, tags, 85.00 FROM v21_dishes;

    INSERT INTO public.cycle_day_dishes (week_id, day_name, category_id, dish_id, display_order)
    SELECT s.week_number, s.day_name, s.category_id, d.id, s.ord
    FROM v21_slots s JOIN v21_dishes d ON d.category_id = s.category_id AND d.dish = s.dish
    ON CONFLICT DO NOTHING;
  END IF;
END$$;

-- The old table is kept read-only for checking the copy.
DROP POLICY IF EXISTS "cycle plans chef edit" ON public.cycle_day_plans;
DROP POLICY IF EXISTS "cycle_day_plans_manage" ON public.cycle_day_plans;
REVOKE INSERT, UPDATE, DELETE ON public.cycle_day_plans FROM anon, authenticated;

-- ============================================================================
-- 6b. Rules enforced by the database
-- ============================================================================
-- A dish can only carry tags from the dietary tag list.
CREATE OR REPLACE FUNCTION public.check_dietary_tags()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_unknown TEXT;
BEGIN
  SELECT t INTO v_unknown
  FROM UNNEST(COALESCE(NEW.dietary_tags, '{}')) AS t
  WHERE NOT EXISTS (SELECT 1 FROM public.dietary_tags d WHERE d.name = t)
  LIMIT 1;
  IF v_unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Unknown dietary tag "%". Add it to the dietary tags list first.', LEFT(v_unknown, 40)
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_cycle_dishes_tags ON public.cycle_dishes;
CREATE TRIGGER trg_cycle_dishes_tags BEFORE INSERT OR UPDATE OF dietary_tags ON public.cycle_dishes
  FOR EACH ROW EXECUTE FUNCTION public.check_dietary_tags();
DROP TRIGGER IF EXISTS trg_menu_items_tags ON public.menu_items;
CREATE TRIGGER trg_menu_items_tags BEFORE INSERT OR UPDATE OF dietary_tags ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.check_dietary_tags();

-- Renaming or deleting a tag updates every dish that carries it.
CREATE OR REPLACE FUNCTION public.cascade_dietary_tag_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.menu_items SET dietary_tags = array_replace(dietary_tags, OLD.name, NEW.name)
    WHERE OLD.name = ANY(dietary_tags);
    UPDATE public.cycle_dishes SET dietary_tags = array_replace(dietary_tags, OLD.name, NEW.name)
    WHERE OLD.name = ANY(dietary_tags);
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.menu_items SET dietary_tags = array_remove(dietary_tags, OLD.name)
    WHERE OLD.name = ANY(dietary_tags);
    UPDATE public.cycle_dishes SET dietary_tags = array_remove(dietary_tags, OLD.name)
    WHERE OLD.name = ANY(dietary_tags);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_dietary_tags_cascade ON public.dietary_tags;
CREATE TRIGGER trg_dietary_tags_cascade AFTER UPDATE OF name OR DELETE ON public.dietary_tags
  FOR EACH ROW EXECUTE FUNCTION public.cascade_dietary_tag_change();

-- A day's dishes cannot change while customers can see that week.
CREATE OR REPLACE FUNCTION public.guard_cycle_day_dishes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND public.cycle_week_is_locked(OLD.week_id) THEN
    RAISE EXCEPTION 'This week is already showing in the customer calendar, so its dishes per day are locked. Dish details (name, price, sold out) can still be edited.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF public.cycle_week_is_locked(NEW.week_id) THEN
      RAISE EXCEPTION 'This week is already showing in the customer calendar, so its dishes per day are locked. Dish details (name, price, sold out) can still be edited.'
        USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cycle_weeks WHERE id = NEW.week_id AND is_active) THEN
      RAISE EXCEPTION 'That week has been removed' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.menu_categories
                   WHERE id = NEW.category_id AND menu_type = 'chefs_choice' AND id <> 'cat_chefs_choice') THEN
      RAISE EXCEPTION 'Choose a Chef''s Choice category' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.cycle_dishes WHERE id = NEW.dish_id AND NOT is_deleted) THEN
      RAISE EXCEPTION 'That dish has been deleted' USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_cycle_day_dishes ON public.cycle_day_dishes;
CREATE TRIGGER trg_guard_cycle_day_dishes BEFORE INSERT OR UPDATE OR DELETE ON public.cycle_day_dishes
  FOR EACH ROW EXECUTE FUNCTION public.guard_cycle_day_dishes();

-- Shared start of every structural change. Checks the caller is an admin, serialises
-- changes, refuses if orders exist from the first editable Monday, then pins every Monday
-- customers can see (and the first editable one) to the week it shows now.
-- Returns the first editable Monday.
CREATE OR REPLACE FUNCTION public.cycle_begin_structural_change()
RETURNS DATE
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first DATE;
  v_monday DATE;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can change the cycle' USING ERRCODE = '42501';
  END IF;

  LOCK TABLE public.cycle_schedule, public.cycle_weeks IN SHARE ROW EXCLUSIVE MODE;

  v_first := public.cycle_first_editable_monday();

  -- Checkout cannot accept these dates, so normally there are none; this stops a change if
  -- one ever exists. Unpaid checkouts count while PayFast may still confirm them (7 days).
  IF EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.target_delivery_date >= v_first
      AND (o.status <> 'cancelled' OR o.created_at > NOW() - INTERVAL '7 days')
  ) THEN
    RAISE EXCEPTION 'Customers already have orders from %, so the cycle cannot be restructured from that week.',
      TO_CHAR(v_first, 'FMDD Mon YYYY') USING ERRCODE = '42501';
  END IF;

  v_monday := DATE_TRUNC('week', (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE)::DATE;
  WHILE v_monday <= v_first LOOP
    INSERT INTO public.cycle_schedule (starts_on, week_number, set_by)
    VALUES (v_monday, public.cycle_week_for_date(v_monday), auth.uid())
    ON CONFLICT (starts_on) DO NOTHING;
    v_monday := v_monday + 7;
  END LOOP;

  RETURN v_first;
END;
$$;
REVOKE ALL ON FUNCTION public.cycle_begin_structural_change() FROM PUBLIC, anon, authenticated;

-- Choose the week that runs from the first Monday customers cannot see yet.
DROP FUNCTION IF EXISTS public.admin_set_cycle_week(INT);
CREATE FUNCTION public.admin_set_cycle_week(p_week INT)
RETURNS DATE
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first DATE;
BEGIN
  v_first := public.cycle_begin_structural_change();
  IF NOT EXISTS (SELECT 1 FROM public.cycle_weeks WHERE id = p_week AND is_active) THEN
    RAISE EXCEPTION 'Choose an active week' USING ERRCODE = '22023';
  END IF;
  UPDATE public.cycle_schedule SET week_number = p_week, set_by = auth.uid(), created_at = NOW()
  WHERE starts_on = v_first;
  PERFORM public.sync_cycle_active_flag();
  RETURN v_first;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_cycle_week(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_cycle_week(INT) TO authenticated;

-- Add a week at the end of the order, optionally copying another week's dishes.
CREATE OR REPLACE FUNCTION public.admin_add_cycle_week(p_title TEXT, p_description TEXT, p_copy_from INT DEFAULT NULL)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id INT;
BEGIN
  PERFORM public.cycle_begin_structural_change();
  IF (SELECT COUNT(*) FROM public.cycle_weeks WHERE is_active) >= 52 THEN
    RAISE EXCEPTION 'A cycle can have at most 52 weeks' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.cycle_weeks (position, title, description)
  VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM public.cycle_weeks),
          TRIM(p_title), LEFT(TRIM(COALESCE(p_description, '')), 300))
  RETURNING id INTO v_id;

  IF p_copy_from IS NOT NULL THEN
    INSERT INTO public.cycle_day_dishes (week_id, day_name, category_id, dish_id, display_order)
    SELECT v_id, p.day_name, p.category_id, p.dish_id, p.display_order
    FROM public.cycle_day_dishes p
    JOIN public.cycle_dishes d ON d.id = p.dish_id AND NOT d.is_deleted
    JOIN public.menu_categories c ON c.id = p.category_id AND c.menu_type = 'chefs_choice'
    WHERE p.week_id = p_copy_from;
  END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_add_cycle_week(TEXT, TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_cycle_week(TEXT, TEXT, INT) TO authenticated;

-- Remove a week customers cannot see. The rotation carries on with the week after it.
CREATE OR REPLACE FUNCTION public.admin_remove_cycle_week(p_week INT)
RETURNS DATE
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first DATE;
  v_pos INT;
  v_next INT;
BEGIN
  v_first := public.cycle_begin_structural_change();
  IF public.cycle_week_is_locked(p_week) THEN
    RAISE EXCEPTION 'This week is already showing in the customer calendar and cannot be removed yet.'
      USING ERRCODE = '42501';
  END IF;

  SELECT position INTO v_pos FROM public.cycle_weeks WHERE id = p_week AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That week has already been removed' USING ERRCODE = '22023';
  END IF;
  IF (SELECT COUNT(*) FROM public.cycle_weeks WHERE is_active) <= 1 THEN
    RAISE EXCEPTION 'The cycle needs at least one week' USING ERRCODE = '22023';
  END IF;

  -- The week after it in the current order, wrapping round to the first.
  SELECT id INTO v_next FROM public.cycle_weeks
  WHERE is_active AND id <> p_week
  ORDER BY ((position, id) > (v_pos, p_week)) DESC, position, id
  LIMIT 1;

  UPDATE public.cycle_weeks SET is_active = FALSE, removed_at = NOW() WHERE id = p_week;
  UPDATE public.cycle_schedule SET week_number = v_next, set_by = auth.uid()
  WHERE starts_on >= v_first AND week_number = p_week;

  PERFORM public.sync_cycle_active_flag();
  RETURN v_first;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_remove_cycle_week(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_cycle_week(INT) TO authenticated;

-- Move a week one place earlier (-1) or later (+1) in the order.
CREATE OR REPLACE FUNCTION public.admin_move_cycle_week(p_week INT, p_direction INT)
RETURNS DATE
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first DATE;
  v_pos INT;
  v_other INT;
  v_other_pos INT;
BEGIN
  IF p_direction NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Move by one place at a time' USING ERRCODE = '22023';
  END IF;
  v_first := public.cycle_begin_structural_change();

  SELECT position INTO v_pos FROM public.cycle_weeks WHERE id = p_week AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That week has been removed' USING ERRCODE = '22023';
  END IF;

  IF p_direction = 1 THEN
    SELECT id, position INTO v_other, v_other_pos FROM public.cycle_weeks
    WHERE is_active AND (position, id) > (v_pos, p_week) ORDER BY position, id LIMIT 1;
  ELSE
    SELECT id, position INTO v_other, v_other_pos FROM public.cycle_weeks
    WHERE is_active AND (position, id) < (v_pos, p_week) ORDER BY position DESC, id DESC LIMIT 1;
  END IF;
  IF v_other IS NULL THEN
    RETURN v_first;
  END IF;

  -- Positions are made distinct first so a swap of equal positions still changes the order.
  UPDATE public.cycle_weeks SET position = v_other_pos WHERE id = p_week;
  UPDATE public.cycle_weeks SET position = v_pos WHERE id = v_other;
  IF v_pos = v_other_pos THEN
    UPDATE public.cycle_weeks SET position = position + p_direction WHERE id = p_week;
  END IF;
  RETURN v_first;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_move_cycle_week(INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_move_cycle_week(INT, INT) TO authenticated;

-- A week's title and description can change at any time.
CREATE OR REPLACE FUNCTION public.admin_update_cycle_week(p_week INT, p_title TEXT, p_description TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Only admins can change the cycle' USING ERRCODE = '42501';
  END IF;
  UPDATE public.cycle_weeks
  SET title = TRIM(p_title), description = LEFT(TRIM(COALESCE(p_description, '')), 300)
  WHERE id = p_week AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That week has been removed' USING ERRCODE = '22023';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_cycle_week(INT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_cycle_week(INT, TEXT, TEXT) TO authenticated;

-- ============================================================================
-- 7. Checkout
-- ============================================================================
-- Patched in place, as v11 and v17 did, so earlier fixes to create_checkout are kept.
-- Fails loudly if the function no longer looks as expected.
DO $$
DECLARE
  v_def TEXT := pg_get_functiondef('public.create_checkout(jsonb)'::regprocedure);
  v_new TEXT;
  m TEXT;

  -- Each marker must appear exactly once, or nothing is changed.
  m_decl TEXT := '  v_lines JSONB;';
  m_reset TEXT := '      v_selected := ''[]''::jsonb;';
  m_horizon TEXT := 'IF v_date > (v_now_sast::DATE + 31) THEN';
  m_branch TEXT := 'IF v_item_id LIKE ''chef\_%'' THEN';
  m_line TEXT := '''menu_item_id'', v_item_id, ''dish_name'', v_name,';
  m_cols TEXT := 'order_id, menu_item_id, dish_name, size,';
  m_select TEXT := 'SELECT v_order, l.menu_item_id, l.dish_name,';
  m_record TEXT := 'menu_item_id TEXT, dish_name TEXT,';
BEGIN
  IF POSITION('cycle_day_dishes' IN v_def) > 0 THEN
    RETURN; -- Already applied.
  END IF;

  FOREACH m IN ARRAY ARRAY[m_decl, m_reset, m_horizon, m_branch, m_line, m_cols, m_select, m_record] LOOP
    IF (LENGTH(v_def) - LENGTH(REPLACE(v_def, m, ''))) / LENGTH(m) <> 1 THEN
      RAISE EXCEPTION 'create_checkout has changed (marker "%"); update migration v21', m;
    END IF;
  END LOOP;
  v_new := v_def;

  v_new := REPLACE(v_new, m_decl, m_decl || E'\n  v_cyc RECORD;\n  v_cycle_dish UUID;');
  v_new := REPLACE(v_new, m_reset, m_reset || E'\n      v_cycle_dish := NULL;');

  -- Nothing beyond the last day customers can see can be ordered.
  v_new := REPLACE(v_new, m_horizon, 'IF v_date > public.customer_order_horizon() THEN');

  v_new := REPLACE(v_new, m_branch, $branch$IF v_item_id LIKE 'cyc\_%' THEN
        -- Chef's Choice: cyc_<placement id>. Served on the delivery date's week and weekday only.
        SELECT d.id, d.name, d.price_regular, d.price_large, p.category_id INTO v_cyc
        FROM public.cycle_day_dishes p
        JOIN public.cycle_dishes d ON d.id = p.dish_id
        JOIN public.menu_categories cat ON cat.id = p.category_id AND cat.is_active
        WHERE p.id::TEXT = SUBSTR(v_item_id, 5)
          AND p.day_name = TRIM(TO_CHAR(v_date, 'Day'))
          AND p.week_id = public.cycle_week_for_date(v_date)
          AND d.is_available AND NOT d.is_deleted;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'A Chef''s Choice meal in your cart is not served on %. Please remove it.',
            TO_CHAR(v_date, 'FMDay FMDD Mon') USING ERRCODE = '22023';
        END IF;
        IF v_size = 'large' AND v_cyc.price_large IS NULL THEN
          RAISE EXCEPTION '% has no large size', v_cyc.name USING ERRCODE = '22023';
        END IF;
        v_name := v_cyc.name;
        v_unit := CASE WHEN v_size = 'large' THEN v_cyc.price_large ELSE v_cyc.price_regular END;
        v_cycle_dish := v_cyc.id;
        v_item_id := NULL;
        SELECT COALESCE(NULLIF(c.add_ons, '[]'::jsonb), parent.add_ons) INTO v_category_addons
        FROM public.menu_categories c
        LEFT JOIN public.menu_categories parent ON parent.id = 'cat_chefs_choice'
        WHERE c.id = v_cyc.category_id;
      ELSIF v_item_id LIKE 'chef\_%' THEN
        RAISE EXCEPTION 'Your cart has a Chef''s Choice meal from the old menu. Please remove it and add it again.'
          USING ERRCODE = '22023';$branch$);

  v_new := REPLACE(v_new, m_line, '''cycle_dish_id'', v_cycle_dish, ' || m_line);
  v_new := REPLACE(v_new, m_cols, 'order_id, menu_item_id, cycle_dish_id, dish_name, size,');
  v_new := REPLACE(v_new, m_select, 'SELECT v_order, l.menu_item_id, l.cycle_dish_id, l.dish_name,');
  v_new := REPLACE(v_new, m_record, 'menu_item_id TEXT, cycle_dish_id UUID, dish_name TEXT,');

  EXECUTE v_new;
END$$;

-- ============================================================================
-- 8. Live updates and record
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['cycle_weeks', 'cycle_dishes', 'cycle_day_dishes', 'dietary_tags'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END$$;

SELECT public.sync_cycle_active_flag();

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v21_modular_chefs_cycle',
        'Editable Chef''s Choice weeks, dishes and categories; dietary tags list; weeks lock once visible in the customer calendar; checkout limited to the customer calendar')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- Check afterwards (each on its own):
--   SELECT public.customer_order_horizon(), public.cycle_first_editable_monday();
--   SELECT * FROM public.cycle_weeks ORDER BY position;
--   SELECT d, public.cycle_week_for_date(d::DATE) FROM generate_series(CURRENT_DATE, CURRENT_DATE + 63, 7) d;
--   SELECT COUNT(*) FROM public.cycle_dishes;           -- one per distinct dish per section
--   SELECT COUNT(*) FROM public.cycle_day_dishes;       -- one per filled slot of cycle_day_plans
--   SELECT week_id, COUNT(*) FROM public.cycle_day_dishes GROUP BY 1 ORDER BY 1;
--   SELECT id, public.cycle_week_is_locked(id) FROM public.cycle_weeks ORDER BY position;
