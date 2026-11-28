-- v29 rules tests. LOCAL ONLY. Every line printed should start with PASS.
\set ON_ERROR_STOP 0
CREATE OR REPLACE FUNCTION pg_temp.check(p_ok BOOLEAN, p_name TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% %', CASE WHEN p_ok THEN 'PASS' ELSE 'FAIL' END, p_name;
END $$;

-- ---------------------------------------------------------------- the real client data
SELECT pg_temp.check(
  (SELECT array_agg(name ORDER BY name) FROM public.companies) = ARRAY['Betway', 'eCOGRA', 'RCL Foods', 'TATA'],
  'companies are Betway, eCOGRA, RCL Foods and TATA (TATA renamed, Betway added)');
SELECT pg_temp.check(
  (SELECT discount_value FROM public.companies WHERE name = 'Betway') = 0,
  'a newly added company gets no discount until an admin sets one');
SELECT pg_temp.check(
  (SELECT string_agg(l.location_name || '|' || l.street_address, ' ; ' ORDER BY l.location_name)
   FROM public.delivery_locations l JOIN public.companies c ON c.id = l.company_id WHERE c.name = 'Betway')
  = 'Betway JHB|34 Melrose Boulevard, Melrose Arch ; Betway PTA|Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria',
  'Betway has its JHB and PTA sites with the exact addresses');
SELECT pg_temp.check(
  (SELECT array_agg(f.floor_label ORDER BY f.sort_order) FROM public.dropoff_floors f
   JOIN public.delivery_locations l ON l.id = f.location_id WHERE l.location_name = 'Betway JHB')
  = ARRAY['1st Floor Delivery', '3rd Floor Delivery'],
  'Betway JHB offers 1st and 3rd floor, in that order');
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.dropoff_floors f JOIN public.delivery_locations l ON l.id = f.location_id
              WHERE l.location_name IN ('Betway PTA', 'eCOGRA Rosebank', 'TATA Illovo', 'RCL Bedfordview')),
  'PTA, eCOGRA, TATA and RCL have no floor choice');
SELECT pg_temp.check(
  (SELECT string_agg(street_address, ' ; ' ORDER BY location_name) FROM public.delivery_locations
   WHERE location_name IN ('eCOGRA Rosebank', 'TATA Illovo', 'RCL Bedfordview'))
  = 'North Tower, 160 Jan Smuts Avenue, Rosebank ; 15E Riley Road, Riley Road Office Park, Bedfordview ; TATA House, 39 Ferguson Road, Illovo',
  'eCOGRA, RCL and TATA addresses are exact');
SELECT pg_temp.check(
  (SELECT COUNT(*) FROM public.delivery_locations) = 5,
  'the sample sites are gone (5 real sites remain)');
SELECT pg_temp.check(
  (SELECT delivery_location_id = '10000000-0000-0000-0000-000000000001' AND location_name = 'eCOGRA Rosebank'
          AND delivery_floor = 'eCOGRA Rosebank' FROM public.profiles WHERE email = 'ahmed@ecogra.test'),
  'a customer on a sample site keeps the same site, now with the real name');
SELECT pg_temp.check(
  (SELECT delivery_location_id = '10000000-0000-0000-0000-000000000001' AND delivery_floor = 'eCOGRA Rosebank'
   FROM public.profiles WHERE email = 'kloof@ecogra.test'),
  'a customer on a removed sample site moves to the real site');
SELECT pg_temp.check(
  (SELECT delivery_floor = 'TATA Illovo' AND building_name = 'TATA House' FROM public.profiles WHERE email = 'tamryn@tata.test'),
  'a made-up floor is replaced by the site drop-off');
SELECT pg_temp.check(
  (SELECT delivery_address = 'North Tower, 160 Jan Smuts Avenue, Rosebank' AND delivery_floor = 'eCOGRA Rosebank'
   FROM public.orders WHERE order_number = 'OPEN-KLOOF'),
  'an open order follows its customer to the real address');
SELECT pg_temp.check(
  (SELECT delivery_address IS NULL AND company_location = 'eCOGRA Rosebank Hub' FROM public.orders WHERE order_number = 'PAST-ROSEBANK'),
  'a delivered order keeps its history untouched');

-- ---------------------------------------------------------------- a Betway customer
INSERT INTO public.profiles (id, email, role, company_id, delivery_location_id, location_name, building_name, delivery_floor)
SELECT 'b0000000-0000-0000-0000-000000000001', 'sam@betway.test', 'user', l.company_id, l.id, l.location_name, l.building_name, '1st Floor Delivery'
FROM public.delivery_locations l WHERE l.location_name = 'Betway JHB';
INSERT INTO public.profiles (id, email, role, company_id, delivery_location_id, location_name, building_name, delivery_floor)
SELECT 'b0000000-0000-0000-0000-000000000002', 'pat@betway.test', 'user', l.company_id, l.id, l.location_name, l.building_name, 'Betway PTA'
FROM public.delivery_locations l WHERE l.location_name = 'Betway PTA';

SET ROLE authenticated;
SELECT set_config('test.uid', 'b0000000-0000-0000-0000-000000000001', false);

UPDATE public.profiles SET delivery_floor = '3rd Floor Delivery' WHERE id = auth.uid();
SELECT pg_temp.check((SELECT delivery_floor FROM public.profiles WHERE id = auth.uid()) = '3rd Floor Delivery',
  'a JHB customer can pick the 3rd floor');

DO $$ BEGIN
  UPDATE public.profiles SET delivery_floor = 'Penthouse' WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a customer cannot invent a floor');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot invent a floor');
END $$;

UPDATE public.profiles SET location_name = 'Betway PTA' WHERE id = auth.uid();
SELECT pg_temp.check(
  (SELECT location_name = 'Betway PTA' AND delivery_floor = 'Betway PTA' AND building_name = 'Raging River Office Park'
   FROM public.profiles WHERE id = auth.uid()),
  'switching to PTA drops the JHB floor and uses the PTA drop-off');

DO $$ BEGIN
  UPDATE public.profiles SET delivery_floor = '1st Floor Delivery' WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a PTA customer cannot pick a JHB floor');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a PTA customer cannot pick a JHB floor');
END $$;

DO $$ BEGIN
  UPDATE public.profiles SET location_name = 'eCOGRA Rosebank' WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a customer cannot pick another company''s site');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot pick another company''s site');
END $$;

DO $$ BEGIN
  UPDATE public.profiles SET company_id = (SELECT id FROM public.companies WHERE name = 'TATA') WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a customer cannot change company');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot change company');
END $$;

UPDATE public.profiles SET delivery_location_id = NULL, building_name = 'Fake' WHERE id = auth.uid();
SELECT pg_temp.check(
  (SELECT delivery_location_id IS NOT NULL AND building_name = 'Raging River Office Park' FROM public.profiles WHERE id = auth.uid()),
  'the site id and building always come from the company record');

-- Company data is read-only for customers.
DO $$ BEGIN
  INSERT INTO public.delivery_locations (company_id, location_name, building_name, street_address)
  SELECT company_id, 'My Desk', 'x', 'x' FROM public.profiles WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a customer cannot add a site');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot add a site');
END $$;
DO $$ BEGIN
  INSERT INTO public.dropoff_floors (location_id, floor_label) SELECT delivery_location_id, 'My Desk' FROM public.profiles WHERE id = auth.uid();
  PERFORM pg_temp.check(FALSE, 'a customer cannot add a floor');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot add a floor');
END $$;
UPDATE public.delivery_locations SET street_address = 'Hacked' WHERE TRUE;
UPDATE public.dropoff_floors SET floor_label = 'Hacked' WHERE TRUE;
UPDATE public.companies SET name = 'Hacked' WHERE TRUE;
DELETE FROM public.dropoff_floors WHERE TRUE;
DELETE FROM public.delivery_locations WHERE TRUE;
RESET ROLE;
SELECT pg_temp.check(
  NOT EXISTS (SELECT 1 FROM public.delivery_locations WHERE street_address = 'Hacked')
  AND NOT EXISTS (SELECT 1 FROM public.dropoff_floors WHERE floor_label = 'Hacked')
  AND NOT EXISTS (SELECT 1 FROM public.companies WHERE name = 'Hacked')
  AND (SELECT COUNT(*) FROM public.delivery_locations) = 5
  AND (SELECT COUNT(*) FROM public.dropoff_floors) = 2,
  'a customer cannot edit or delete companies, sites or floors');

SET ROLE authenticated;
DO $$ BEGIN
  PERFORM public.admin_save_company_sites((SELECT company_id FROM public.profiles WHERE id = auth.uid()),
    '[{"locationName":"Mine","streetAddress":"x"}]'::jsonb);
  PERFORM pg_temp.check(FALSE, 'a customer cannot save sites');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot save sites');
END $$;
DO $$ BEGIN
  PERFORM public.apply_company_sites((SELECT company_id FROM public.profiles WHERE id = auth.uid()),
    '[{"locationName":"Mine","streetAddress":"x"}]'::jsonb);
  PERFORM pg_temp.check(FALSE, 'a customer cannot call the internal site function');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot call the internal site function');
END $$;
DO $$ BEGIN
  PERFORM public.is_valid_site_dropoff(NULL, 'x');
  PERFORM pg_temp.check(FALSE, 'customers cannot call the drop-off helpers directly');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'customers cannot call the drop-off helpers directly');
END $$;

-- Orders: the site, floor and address come from the database.
INSERT INTO public.orders (user_id, company_id, target_delivery_date, delivery_floor, company_location, status, order_number, delivery_address, delivery_location_id)
SELECT auth.uid(), company_id, CURRENT_DATE + 5, '1st Floor Delivery', location_name, 'pending_payment', 'PTA-ORDER', 'My house',
       (SELECT id FROM public.delivery_locations WHERE location_name = 'Betway JHB')
FROM public.profiles WHERE id = auth.uid();
RESET ROLE;
SELECT pg_temp.check(
  (SELECT delivery_floor = 'Betway PTA'
          AND delivery_address = 'Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria'
          AND delivery_location_id = (SELECT id FROM public.delivery_locations WHERE location_name = 'Betway PTA')
   FROM public.orders WHERE order_number = 'PTA-ORDER'),
  'a new order gets its site, a floor at that site and the site address, whatever the app sent');
SET ROLE authenticated;
DO $$ BEGIN
  UPDATE public.orders SET delivery_address = 'My house' WHERE order_number = 'PTA-ORDER';
  PERFORM pg_temp.check(FALSE, 'a customer cannot change an order''s address');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'a customer cannot change an order''s address');
END $$;
RESET ROLE;

-- ---------------------------------------------------------------- admins edit sites and floors
SET ROLE authenticated;
SELECT set_config('test.uid', 'a0000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE
  v_company UUID := (SELECT id FROM public.companies WHERE name = 'Betway');
  v_jhb UUID := (SELECT id FROM public.delivery_locations WHERE location_name = 'Betway JHB');
  v_pta UUID := (SELECT id FROM public.delivery_locations WHERE location_name = 'Betway PTA');
  v_result JSONB;
BEGIN
  UPDATE public.profiles SET location_name = 'Betway JHB', delivery_location_id = v_jhb, delivery_floor = '3rd Floor Delivery'
  WHERE email = 'sam@betway.test';
  v_result := public.admin_save_company_sites(v_company, jsonb_build_array(
    jsonb_build_object('id', v_jhb, 'locationName', 'Betway JHB', 'buildingName', 'Melrose Arch',
      'streetAddress', '34 Melrose Boulevard, Melrose Arch', 'floors', jsonb_build_array('1st Floor Delivery')),
    jsonb_build_object('id', v_pta, 'locationName', 'Betway PTA', 'buildingName', 'Raging River Office Park',
      'streetAddress', 'Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria',
      'floors', jsonb_build_array('Ground Floor Reception', '2nd Floor'))));
  PERFORM pg_temp.check(v_result ->> 'customersMoved' = '0', 'admin save reports no customers moved');
END $$;
RESET ROLE;
SELECT pg_temp.check((SELECT delivery_floor FROM public.profiles WHERE email = 'sam@betway.test') = '1st Floor Delivery',
  'removing a floor moves its customers to the site default');
SELECT pg_temp.check((SELECT delivery_floor FROM public.profiles WHERE email = 'pat@betway.test') = 'Ground Floor Reception',
  'adding floors to a site moves its customers to the first floor');
SELECT pg_temp.check((SELECT delivery_floor FROM public.orders WHERE order_number = 'PTA-ORDER') = 'Ground Floor Reception',
  'open orders at the site follow the new floors');

SET ROLE authenticated;
SELECT set_config('test.uid', 'a0000000-0000-0000-0000-000000000001', false);
DO $$ BEGIN
  PERFORM public.admin_save_company_sites((SELECT id FROM public.companies WHERE name = 'Betway'), '[]'::jsonb);
  PERFORM pg_temp.check(FALSE, 'a company keeps at least one site');
EXCEPTION WHEN invalid_parameter_value THEN PERFORM pg_temp.check(TRUE, 'a company keeps at least one site');
END $$;
DO $$ BEGIN
  PERFORM public.admin_save_company_sites((SELECT id FROM public.companies WHERE name = 'Betway'),
    '[{"locationName":"A","streetAddress":"x","floors":["1st","1ST"]}]'::jsonb);
  PERFORM pg_temp.check(FALSE, 'floor names at a site are unique');
EXCEPTION WHEN invalid_parameter_value THEN PERFORM pg_temp.check(TRUE, 'floor names at a site are unique');
END $$;
DO $$ BEGIN
  PERFORM public.admin_save_company_sites((SELECT id FROM public.companies WHERE name = 'Betway'),
    jsonb_build_array(jsonb_build_object('id', (SELECT id FROM public.delivery_locations WHERE location_name = 'TATA Illovo'),
      'locationName', 'Stolen', 'streetAddress', 'x')));
  PERFORM pg_temp.check(FALSE, 'an admin cannot move another company''s site by id');
EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.check(TRUE, 'an admin cannot move another company''s site by id');
END $$;
DO $$ BEGIN
  PERFORM public.admin_save_company_sites((SELECT id FROM public.companies WHERE name = 'Betway'),
    '[{"locationName":"A","streetAddress":""}]'::jsonb);
  PERFORM pg_temp.check(FALSE, 'every site needs an address');
EXCEPTION WHEN invalid_parameter_value THEN PERFORM pg_temp.check(TRUE, 'every site needs an address');
END $$;
RESET ROLE;
SELECT pg_temp.check((SELECT location_name FROM public.delivery_locations
                      WHERE id = (SELECT delivery_location_id FROM public.profiles WHERE email = 'tamryn@tata.test')) = 'TATA Illovo',
  'rejected saves change nothing');
