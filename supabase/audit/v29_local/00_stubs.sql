-- Stand-in schema for testing v29 on a throwaway LOCAL Postgres. Not for production.
-- run_local_tests.sh then loads the real guards from v7, v8, v10, v19 and v24.
DO $r$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; END IF; END $r$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, email_confirmed_at TIMESTAMPTZ);
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::UUID $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
CREATE TYPE public.app_role AS ENUM ('user', 'chef', 'admin');
CREATE TYPE public.discount_type AS ENUM ('percentage', 'fixed_zar');
CREATE TABLE public.applied_migrations (version TEXT PRIMARY KEY, notes TEXT, applied_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.staff_invites (id UUID, used_by UUID, role public.app_role, email TEXT, used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ);

-- As schema v1.
CREATE TABLE public.companies (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL UNIQUE, slug TEXT UNIQUE,
  street_address TEXT NOT NULL, city TEXT NOT NULL DEFAULT 'Johannesburg', postal_code TEXT NOT NULL DEFAULT '2196',
  discount_type public.discount_type DEFAULT 'percentage', discount_value NUMERIC(10,2) DEFAULT 10.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE public.company_domains (id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE, domain TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE);
CREATE TABLE public.delivery_locations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE, location_name TEXT NOT NULL, building_name TEXT NOT NULL,
  street_address TEXT NOT NULL, city TEXT NOT NULL DEFAULT 'Johannesburg', postal_code TEXT NOT NULL DEFAULT '2196',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE public.dropoff_floors (id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES public.delivery_locations(id) ON DELETE CASCADE, floor_label TEXT NOT NULL,
  description TEXT, is_default BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE public.profiles (id UUID PRIMARY KEY, email TEXT UNIQUE, full_name TEXT, role public.app_role NOT NULL DEFAULT 'user',
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  delivery_location_id UUID REFERENCES public.delivery_locations(id) ON DELETE SET NULL,
  delivery_floor TEXT DEFAULT 'Floor 3 (Reception Pantry)', building_name TEXT, location_name TEXT,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE TABLE public.orders (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), order_number TEXT, user_id UUID, company_id UUID,
  target_delivery_date DATE, delivery_floor TEXT, company_location TEXT, status TEXT, total_amount NUMERIC,
  itn_verified_at TIMESTAMPTZ, updated_at TIMESTAMPTZ DEFAULT NOW(), created_at TIMESTAMPTZ DEFAULT NOW());
CREATE TABLE public.broadcast_messages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT, message TEXT,
  target_audience TEXT, is_active BOOLEAN, recipient_count INT);
CREATE PUBLICATION supabase_realtime;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- RLS as production: the schema v1 admin write policies (v8 read policies come in 05_policies.sql).
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dropoff_floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_domains ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.is_admin(p UUID) RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS
  $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = p AND role = 'admin' AND NOT is_suspended) $$;
CREATE POLICY "admin_companies_all" ON public.companies FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "admin_locations_all" ON public.delivery_locations FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "admin_dropoff_floors_all" ON public.dropoff_floors FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "admin_domains_all" ON public.company_domains FOR ALL TO authenticated USING (public.is_admin(auth.uid()));
