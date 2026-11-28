-- READ ONLY. Run after v28 and before migration_v29_client_sites_and_floors.sql. Changes nothing.

-- 1. v28 must be applied first. Expect v28 listed (and v29 not yet).
SELECT version, applied_at FROM public.applied_migrations
WHERE version IN ('v28_covered_orders_cart_sync_status_log', 'v29_client_sites_and_floors');

-- 2. Each client must match at most ONE company, or v29 stops. Expect every count 0 or 1.
--    0 means v29 adds the company (it then needs an email domain before anyone can register).
SELECT client, (SELECT COUNT(*) FROM public.companies c WHERE c.name ILIKE pattern) AS companies_matching,
       (SELECT string_agg(c.name, ', ') FROM public.companies c WHERE c.name ILIKE pattern) AS names
FROM (VALUES ('Betway', '%betway%'), ('eCOGRA', '%ecogra%'), ('TATA', 'tata%'), ('RCL Foods', 'rcl%')) AS t(client, pattern);

-- 3. Companies that are NOT one of the four clients. v29 leaves them as they are; deactivate
--    any sample company in the Admin portal if it should not appear at sign-up.
SELECT name, is_active, (SELECT COUNT(*) FROM public.profiles p WHERE p.company_id = c.id AND p.role::TEXT = 'user') AS customers
FROM public.companies c
WHERE NOT (name ILIKE '%betway%' OR name ILIKE '%ecogra%' OR name ILIKE 'tata%' OR name ILIKE 'rcl%');

-- 4. Today's sites and the customers on each. After v29 each client has its real site(s);
--    customers on a sample site that is removed move to the client's first real site.
SELECT c.name AS company, l.location_name, l.street_address,
       (SELECT COUNT(*) FROM public.profiles p WHERE p.delivery_location_id = l.id AND p.role::TEXT = 'user') AS customers,
       (SELECT string_agg(f.floor_label, ', ') FROM public.dropoff_floors f WHERE f.location_id = l.id) AS floors
FROM public.delivery_locations l JOIN public.companies c ON c.id = l.company_id
ORDER BY c.name, l.created_at;

-- 5. Open orders that will be linked to a real site and address. For information.
SELECT COUNT(*) AS open_orders
FROM public.orders
WHERE target_delivery_date >= (NOW() AT TIME ZONE 'Africa/Johannesburg')::DATE
  AND status::TEXT NOT IN ('cancelled', 'delivered', 'unfulfilled');

-- 6. Nothing from v29 exists yet. Expect no rows.
SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = 'public'
  AND ((table_name = 'orders' AND column_name IN ('delivery_location_id', 'delivery_address'))
    OR (table_name = 'dropoff_floors' AND column_name = 'sort_order'));
