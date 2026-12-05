-- v27: stop promising a fixed 12:00 arrival on orders.
-- orders.delivery_slot defaulted to '12:00 PM Sharp' (v1/v4). New orders now store
-- 'Lunchtime delivery', and existing rows are relabelled so invoices and history agree.
-- The app already shows 'Lunchtime delivery' whatever the column holds; this keeps the data tidy.
-- Safe to re-run. Run in DataGrip as postgres, after v26.
BEGIN;

ALTER TABLE public.orders ALTER COLUMN delivery_slot SET DEFAULT 'Lunchtime delivery';

UPDATE public.orders
   SET delivery_slot = 'Lunchtime delivery'
 WHERE delivery_slot IS NULL OR delivery_slot ILIKE '%12:00%';

INSERT INTO public.applied_migrations (version, notes)
VALUES ('v27_lunchtime_delivery_slot', 'Orders store Lunchtime delivery instead of 12:00 PM Sharp')
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- After COMMIT, check (expect one row: Lunchtime delivery):
-- SELECT delivery_slot, COUNT(*) FROM public.orders GROUP BY delivery_slot;
