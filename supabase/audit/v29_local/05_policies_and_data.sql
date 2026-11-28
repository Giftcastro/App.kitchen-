-- LOCAL ONLY. Loaded after the real helper functions and guards.
-- v8 read policies.
CREATE POLICY "companies_read_own" ON public.companies FOR SELECT TO authenticated
  USING (public.current_user_is_staff() OR id = public.current_user_company_id());
CREATE POLICY "delivery_locations_read_own" ON public.delivery_locations FOR SELECT TO authenticated
  USING (public.current_user_is_staff() OR company_id = public.current_user_company_id());
CREATE POLICY "dropoff_floors_read_own" ON public.dropoff_floors FOR SELECT TO authenticated
  USING (public.current_user_is_staff() OR EXISTS (SELECT 1 FROM public.delivery_locations l
    WHERE l.id = dropoff_floors.location_id AND l.company_id = public.current_user_company_id()));

-- As production (v6/v8): the guards run before every write.
CREATE TRIGGER trg_guard_profile_privileged_columns BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_columns();
CREATE TRIGGER trg_guard_customer_order_changes BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_customer_order_changes();

-- Sample data as production had it before v29: made-up sites, one floor per site named after it.
INSERT INTO public.companies (id, name, slug, street_address) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'eCOGRA', 'ecogra', '160 Jan Smuts Ave, Rosebank'),
  ('c0000000-0000-0000-0000-000000000002', 'TATA Africa Holdings', 'tata-africa', '140 West Street, Sandton'),
  ('c0000000-0000-0000-0000-000000000003', 'RCL Foods', 'rcl-foods', 'Ten Bompas Road');
INSERT INTO public.company_domains (company_id, domain) VALUES ('c0000000-0000-0000-0000-000000000001', 'ecogra.test');
INSERT INTO public.delivery_locations (id, company_id, location_name, building_name, street_address, created_at) VALUES
  ('10000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'eCOGRA Rosebank Hub', 'Rosebank Office Park', '160 Jan Smuts Ave', NOW() - INTERVAL '2 days'),
  ('10000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'eCOGRA Kloof', 'Kloof', 'Kloof', NOW() - INTERVAL '1 day'),
  ('10000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', 'TATA Sandton Towers', 'Tower B', '140 West Street', NOW()),
  ('10000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000003', 'RCL Foods Dunkeld HQ', 'Ten Bompas', 'Ten Bompas Road', NOW());
INSERT INTO public.dropoff_floors (location_id, floor_label, is_default)
SELECT id, location_name, TRUE FROM public.delivery_locations;
INSERT INTO public.profiles (id, email, role, company_id, delivery_location_id, location_name, building_name, delivery_floor) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'admin@ykc.test', 'admin', NULL, NULL, NULL, NULL, NULL),
  ('a0000000-0000-0000-0000-000000000002', 'ahmed@ecogra.test', 'user', 'c0000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001', 'eCOGRA Rosebank Hub', 'Rosebank Office Park', 'eCOGRA Rosebank Hub'),
  ('a0000000-0000-0000-0000-000000000003', 'kloof@ecogra.test', 'user', 'c0000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000002', 'eCOGRA Kloof', 'Kloof', 'eCOGRA Kloof'),
  ('a0000000-0000-0000-0000-000000000004', 'tamryn@tata.test', 'user', 'c0000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000003', 'TATA Sandton Towers', 'Tower B', 'Tower B, Floor 4');
INSERT INTO public.orders (user_id, company_id, target_delivery_date, delivery_floor, company_location, status, order_number) VALUES
  ('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', CURRENT_DATE + 3,
   'eCOGRA Kloof', 'eCOGRA Kloof', 'paid_scheduled', 'OPEN-KLOOF'),
  ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', CURRENT_DATE - 30,
   'eCOGRA Rosebank Hub', 'eCOGRA Rosebank Hub', 'delivered', 'PAST-ROSEBANK');
