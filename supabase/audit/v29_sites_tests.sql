-- READ ONLY. Run after migration_v29_client_sites_and_floors.sql. Changes nothing.
-- (The full rules tests, including what customers are refused, run locally:
--  PGPORT=55432 bash supabase/audit/v29_local/run_local_tests.sh)

-- 1. Expect v29 listed.
SELECT version, applied_at FROM public.applied_migrations WHERE version = 'v29_client_sites_and_floors';

-- 2. The client sites, addresses and floors. Expect exactly:
--    Betway     | Betway JHB      | 34 Melrose Boulevard, Melrose Arch | 1st Floor Delivery, 3rd Floor Delivery
--    Betway     | Betway PTA      | Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria |
--    eCOGRA     | eCOGRA Rosebank | North Tower, 160 Jan Smuts Avenue, Rosebank |
--    RCL Foods  | RCL Bedfordview | 15E Riley Road, Riley Road Office Park, Bedfordview |
--    TATA       | TATA Illovo     | TATA House, 39 Ferguson Road, Illovo |
SELECT c.name AS company, l.location_name, l.street_address,
       (SELECT string_agg(f.floor_label, ', ' ORDER BY f.sort_order) FROM public.dropoff_floors f WHERE f.location_id = l.id) AS floors
FROM public.delivery_locations l JOIN public.companies c ON c.id = l.company_id
WHERE c.name IN ('Betway', 'eCOGRA', 'TATA', 'RCL Foods')
ORDER BY c.name, l.location_name;

-- 3. Every client customer is on one of their company's sites, at a valid drop-off. Expect no rows.
SELECT p.email, c.name AS company, p.location_name, p.delivery_floor
FROM public.profiles p JOIN public.companies c ON c.id = p.company_id
WHERE p.role::TEXT = 'user' AND c.name IN ('Betway', 'eCOGRA', 'TATA', 'RCL Foods')
  AND (p.delivery_location_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.delivery_locations l WHERE l.id = p.delivery_location_id AND l.company_id = p.company_id)
       OR NOT public.is_valid_site_dropoff(p.delivery_location_id, p.delivery_floor));

-- 4. Customers cannot write company, site or floor rows: only admin policies allow writes.
--    Expect only policies whose condition checks is_admin / current_user_is_admin.
SELECT tablename, policyname, cmd, qual FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('companies', 'company_domains', 'delivery_locations', 'dropoff_floors')
  AND cmd <> 'SELECT';

-- 5. The new functions: only admin_save_company_sites is callable by signed-in users.
--    Expect admin_save_company_sites = true and the rest false.
SELECT p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_call
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('admin_save_company_sites', 'apply_company_sites', 'is_valid_site_dropoff',
                    'site_default_dropoff', 'guard_profile_dropoff_matches_site', 'set_order_delivery_point');

-- 6. Open orders and their delivery address. Expect no rows (every open client order has an address).
SELECT o.order_number, o.company_location, o.delivery_floor
FROM public.orders o JOIN public.companies c ON c.id = o.company_id
WHERE c.name IN ('Betway', 'eCOGRA', 'TATA', 'RCL Foods')
  AND o.target_delivery_date >= (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE
  AND o.status::TEXT NOT IN ('cancelled', 'delivered', 'unfulfilled', 'pending_payment')
  AND o.delivery_address IS NULL;
