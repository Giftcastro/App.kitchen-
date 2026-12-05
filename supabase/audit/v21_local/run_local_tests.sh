#!/usr/bin/env bash
# Runs the v21, v23, v24, v25 and v28 rules tests on a throwaway LOCAL Postgres (never production).
# Builds a minimal schema (00_stubs.sql), applies the real create_checkout, cycle and dispatch
# code from v7, v11, v17 and v18, then v21, v23, v24 and v25 (each twice), then the tests. Every line should say PASS.
# Usage: PGPORT=55432 bash supabase/audit/v21_local/run_local_tests.sh
set -euo pipefail
cd "$(dirname "$0")/../../.."
DIR=supabase/audit/v21_local
PORT="${PGPORT:-55432}"
P="psql -h localhost -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
{ sed -n 44,62p supabase/migration_v7_server_checkout.sql
  sed -n 110,379p supabase/migration_v7_server_checkout.sql
  sed -n 75,100p supabase/migration_v11_operations_and_retention.sql
  sed -n 17,162p supabase/migration_v17_cycle_ratings_and_cleanup.sql | grep -v "^BEGIN;"
  sed -n 57,93p supabase/migration_v18_push_notifications.sql
  sed -n 156,171p supabase/migration_v11_operations_and_retention.sql; } > "$DIR/.prior.sql"
$P -c "DROP DATABASE IF EXISTS ykc_v21_test" -c "CREATE DATABASE ykc_v21_test"
$P -d ykc_v21_test -f "$DIR/00_stubs.sql" >/dev/null 2>&1
$P -d ykc_v21_test -f "$DIR/.prior.sql" >/dev/null 2>&1
$P -d ykc_v21_test -f "$DIR/.prior.sql" >/dev/null 2>&1  # production ran v17 twice
$P -d ykc_v21_test -f supabase/migration_v21_modular_chefs_cycle.sql >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v21_modular_chefs_cycle.sql >/dev/null 2>&1  # runs twice: must be safe to re-run
$P -d ykc_v21_test -f supabase/migration_v23_meal_discounts.sql >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v23_meal_discounts.sql >/dev/null 2>&1  # safe to re-run
$P -d ykc_v21_test -f supabase/migration_v24_options_notifications_moves.sql >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v24_options_notifications_moves.sql >/dev/null 2>&1  # safe to re-run
$P -d ykc_v21_test -f "$DIR/40_v25_stubs.sql" >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v25_adjustable_jobs.sql >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v25_adjustable_jobs.sql >/dev/null 2>&1  # safe to re-run
$P -d ykc_v21_test -f supabase/migration_v26_job_window_and_dispatch_message.sql >/dev/null 2>&1
$P -d ykc_v21_test -f supabase/migration_v26_job_window_and_dispatch_message.sql >/dev/null 2>&1  # safe to re-run
{ psql -h localhost -p "$PORT" -U postgres -q -d ykc_v21_test -f "$DIR/10_tests.sql" 2>&1
  psql -h localhost -p "$PORT" -U postgres -q -d ykc_v21_test -f "$DIR/20_v23_tests.sql" 2>&1
  psql -h localhost -p "$PORT" -U postgres -q -d ykc_v21_test -f "$DIR/30_v24_tests.sql" 2>&1
  psql -h localhost -p "$PORT" -U postgres -q -d ykc_v21_test -f "$DIR/40_v25_tests.sql" 2>&1; } \
  | grep -E "PASS|FAIL|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //; s/NOTICE:  //'
# v28 patches the customer order guard, so the real v10 guard is loaded first. It runs last
# because the guard changes how the earlier files' direct order edits behave.
sed -n 64,136p supabase/migration_v10_privacy_and_order_rules.sql > "$DIR/.guard.sql"
$P -d ykc_v21_test -f "$DIR/.guard.sql" >/dev/null
$P -d ykc_v21_test -f "$DIR/50_v28_stubs.sql" >/dev/null
$P -d ykc_v21_test -f supabase/migration_v28_covered_orders_cart_sync_status_log.sql >/dev/null
$P -d ykc_v21_test -f supabase/migration_v28_covered_orders_cart_sync_status_log.sql >/dev/null  # safe to re-run
psql -h localhost -p "$PORT" -U postgres -q -d ykc_v21_test -f "$DIR/50_v28_tests.sql" 2>&1 \
  | grep -E "PASS|FAIL|ERROR" | sed 's/^psql:[^:]*:[0-9]*: //; s/NOTICE:  //'
rm -f "$DIR/.prior.sql" "$DIR/.guard.sql"
