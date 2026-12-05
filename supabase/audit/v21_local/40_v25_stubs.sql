-- Stand-ins v25 needs beyond 00_stubs.sql. LOCAL ONLY.
CREATE OR REPLACE FUNCTION public.current_user_is_staff() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER AS
  $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'chef') AND NOT is_suspended) $$;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE TABLE IF NOT EXISTS vault.decrypted_secrets (name TEXT, decrypted_secret TEXT);
INSERT INTO vault.decrypted_secrets VALUES ('manifest_cron_secret', 'local-secret');
CREATE SCHEMA IF NOT EXISTS net;
CREATE TABLE IF NOT EXISTS net.calls (url TEXT, at TIMESTAMPTZ DEFAULT NOW());
CREATE OR REPLACE FUNCTION net.http_post(url TEXT, headers JSONB, body JSONB) RETURNS BIGINT LANGUAGE sql AS
  $$ INSERT INTO net.calls (url) VALUES (url) RETURNING 1::BIGINT $$;
CREATE TABLE IF NOT EXISTS cron.job (jobname TEXT PRIMARY KEY, schedule TEXT, command TEXT);
CREATE OR REPLACE FUNCTION cron.schedule(a TEXT, b TEXT, c TEXT) RETURNS BIGINT LANGUAGE sql AS
  $$ INSERT INTO cron.job VALUES (a, b, c) ON CONFLICT (jobname) DO UPDATE SET schedule = b RETURNING 1::BIGINT $$;
CREATE OR REPLACE FUNCTION cron.unschedule(a TEXT) RETURNS BOOLEAN LANGUAGE sql AS
  $$ DELETE FROM cron.job WHERE jobname = a RETURNING TRUE $$;
INSERT INTO cron.job VALUES ('morning-kitchen-manifest', '15 7 * * 1-5', 'x'), ('ten-am-dispatch', '0 8 * * 1-5', 'x')
  ON CONFLICT DO NOTHING;
