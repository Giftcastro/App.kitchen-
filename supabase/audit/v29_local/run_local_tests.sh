#!/usr/bin/env bash
# Runs the v29 sites-and-floors tests on a throwaway LOCAL Postgres (never production).
# Builds a stand-in schema with the sample data production had, loads the real guards
# (v7, v8, v10, v19, v24), applies v29 twice (it must be safe to re-run), then the tests.
# Every line printed should start with PASS.
# Usage: PGPORT=55432 bash supabase/audit/v29_local/run_local_tests.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
DIR=supabase/audit/v29_local
PORT="${PGPORT:-55432}"
P="psql -h localhost -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
{ sed -n 457,463p supabase/migration_v7_server_checkout.sql
  sed -n 25,59p supabase/migration_v8_lockdown.sql
  sed -n 64,136p supabase/migration_v10_privacy_and_order_rules.sql
  sed -n 17,37p supabase/migration_v19_onboarding_hardening.sql
  sed -n 125,247p supabase/migration_v19_onboarding_hardening.sql
  sed -n 467,487p supabase/migration_v24_options_notifications_moves.sql; } > "$DIR/.prior.sql"
$P -c "DROP DATABASE IF EXISTS ykc_v29_test" -c "CREATE DATABASE ykc_v29_test"
$P -d ykc_v29_test -f "$DIR/00_stubs.sql" >/dev/null
$P -d ykc_v29_test -f "$DIR/.prior.sql" >/dev/null
$P -d ykc_v29_test -f "$DIR/05_policies_and_data.sql" >/dev/null
$P -d ykc_v29_test -f supabase/migration_v29_client_sites_and_floors.sql
$P -d ykc_v29_test -f supabase/migration_v29_client_sites_and_floors.sql >/dev/null 2>&1  # safe to re-run
psql -h localhost -p "$PORT" -U postgres -q -d ykc_v29_test -f "$DIR/10_tests.sql" 2>&1 \
  | grep -E "PASS|FAIL|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //; s/NOTICE:  //'
rm -f "$DIR/.prior.sql"
