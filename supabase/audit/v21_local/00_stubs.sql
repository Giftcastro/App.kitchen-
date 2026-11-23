-- Minimal stand-in schema for running the v21 tests locally. Not for production.
DO $r$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; END IF; END $r$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::UUID $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
CREATE TYPE public.menu_type AS ENUM ('standard', 'chefs_choice');
CREATE TABLE public.applied_migrations (version TEXT PRIMARY KEY, notes TEXT);
CREATE TABLE public.profiles (id UUID PRIMARY KEY, role TEXT, is_suspended BOOLEAN DEFAULT FALSE, company_id UUID,
  delivery_floor TEXT DEFAULT 'F1', location_name TEXT, email TEXT, full_name TEXT);
CREATE FUNCTION public.is_admin(p UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS
  $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = p AND role = 'admin' AND NOT is_suspended) $$;
CREATE TABLE public.companies (id UUID PRIMARY KEY, name TEXT, is_active BOOLEAN DEFAULT TRUE, distance_km NUMERIC DEFAULT 8,
  delivery_fee_mode TEXT DEFAULT 'free', discount_type TEXT DEFAULT 'percentage', discount_value NUMERIC DEFAULT 0);
CREATE TABLE public.delivery_locations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), company_id UUID, location_name TEXT, building_name TEXT, is_active BOOLEAN DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.dropoff_floors (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), location_id UUID, floor_label TEXT);
CREATE TABLE public.payment_intents (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID, amount NUMERIC,
  status TEXT DEFAULT 'pending', created_at TIMESTAMPTZ DEFAULT NOW(), completed_at TIMESTAMPTZ);
CREATE TABLE public.menu_categories (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  menu_type public.menu_type NOT NULL DEFAULT 'standard', hero_image_url TEXT, display_order INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, add_ons JSONB DEFAULT '[]'::jsonb, updated_at TIMESTAMPTZ);
CREATE TABLE public.menu_items (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, category_id TEXT REFERENCES public.menu_categories(id),
  name TEXT, dietary_tags TEXT[] DEFAULT '{}', price_regular NUMERIC, price_large NUMERIC, is_available BOOLEAN DEFAULT TRUE);
CREATE TABLE public.orders (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_number TEXT, user_id UUID, company_id UUID,
  target_delivery_date DATE, delivery_date_formatted TEXT, delivery_floor TEXT, company_location TEXT, status TEXT, stage INT,
  payment_method TEXT, payment_reference TEXT, payment_intent_id UUID, tax_invoice_number TEXT, item_subtotal NUMERIC,
  discount_type TEXT, discount_value NUMERIC, discount_zar NUMERIC, delivery_fee NUMERIC, vat_amount NUMERIC, total_amount NUMERIC,
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.order_items (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_id UUID REFERENCES public.orders(id),
  menu_item_id TEXT, dish_name TEXT NOT NULL, size TEXT, quantity INT, unit_price NUMERIC, total_price NUMERIC,
  selected_add_ons JSONB, allergy_notes TEXT);
CREATE TABLE public.cycle_rotations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), week_number INT NOT NULL CHECK (week_number BETWEEN 1 AND 8),
  title TEXT NOT NULL, description TEXT, is_active_now BOOLEAN NOT NULL DEFAULT FALSE, is_advance_locked BOOLEAN DEFAULT FALSE, created_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.cycle_day_plans (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), week_number INT NOT NULL, day_name TEXT NOT NULL,
  main_meal TEXT NOT NULL, vegetarian_meal TEXT NOT NULL, healthy_meal TEXT NOT NULL, curry_of_the_day TEXT NOT NULL, gourmet_sandwich TEXT NOT NULL);
CREATE POLICY "cycle_day_plans_manage" ON public.cycle_day_plans FOR ALL TO authenticated USING (true);
CREATE SCHEMA cron; CREATE FUNCTION cron.schedule(a TEXT, b TEXT, c TEXT) RETURNS BIGINT LANGUAGE sql AS $$ SELECT 1::BIGINT $$;
-- seed: 8 weeks, 5 days each, distinct dish names except a repeated curry
INSERT INTO public.cycle_rotations (week_number, title, description, is_active_now)
SELECT n, 'Week ' || n || ' Rotation', 'desc ' || n, n = 1 FROM generate_series(1, 8) n;
INSERT INTO public.cycle_day_plans (week_number, day_name, main_meal, vegetarian_meal, healthy_meal, curry_of_the_day, gourmet_sandwich)
SELECT w, d, 'Main W' || w || ' ' || d, 'Veg W' || w || ' ' || d, 'Healthy W' || w || ' ' || d, 'Butter Chicken Curry',
       CASE WHEN d = 'Friday' THEN '' ELSE 'Sandwich W' || w || ' ' || d END
FROM generate_series(1, 8) w, UNNEST(ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday']) d;
INSERT INTO public.menu_categories (id, name, slug) VALUES ('cat_salad', 'Salads', 'salads');
INSERT INTO public.menu_categories (id, name, slug, menu_type, add_ons) VALUES ('cat_chefs_choice', 'Chef parent', 'chefs-parent', 'chefs_choice', '[{"name":"Extra Rice","price":15}]');
INSERT INTO public.menu_items (id, category_id, name, dietary_tags, price_regular) VALUES ('salad1', 'cat_salad', 'Greek Salad', '{Vegetarian,Spicy}', 90);
CREATE PUBLICATION supabase_realtime;
-- As in production (schema v1): the holidays table already exists, with a required year.
CREATE TABLE public.public_holidays (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL, year INT NOT NULL, is_statutory BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_holidays_select_anon" ON public.public_holidays FOR SELECT USING (true);
INSERT INTO public.public_holidays (holiday_date, name, year) VALUES ('2025-01-01', 'New Year''s Day', 2025), ('2026-12-25', 'Christmas', 2026);
-- Used from v24: messages, and the profile and drop-off columns production has.
CREATE TABLE public.broadcast_messages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT, message TEXT, target_audience TEXT,
  sender_id UUID, is_active BOOLEAN DEFAULT TRUE, recipient_count INT, delivery_date DATE, created_at TIMESTAMPTZ DEFAULT NOW());
ALTER TABLE public.profiles ADD COLUMN building_name TEXT, ADD COLUMN delivery_location_id UUID, ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.companies ADD COLUMN billing_email TEXT;
ALTER TABLE public.dropoff_floors ADD COLUMN is_default BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
