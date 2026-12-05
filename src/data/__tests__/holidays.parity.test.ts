import { SA_PUBLIC_HOLIDAYS } from '../holidays';

// Jest runs in Node; the project has no Node type definitions, so declare what is used.
declare const require: (id: string) => any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');

/**
 * The server works out the customer calendar (and so which cycle weeks are locked, and the
 * furthest date checkout accepts) from public.public_holidays. It must match the app's list,
 * or the two would disagree about which days customers can see.
 */
describe('public holidays match the database', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '../../../supabase/migration_v21_modular_chefs_cycle.sql'),
    'utf8'
  );
  const seeded = new Map<string, string>();
  for (const [, date, name] of sql.matchAll(/\('(\d{4}-\d{2}-\d{2})', '((?:[^']|'')*)'\)/g)) {
    seeded.set(date, name.replace(/''/g, "'"));
  }

  it('seeds every app holiday with the same name', () => {
    for (const [date, name] of Object.entries(SA_PUBLIC_HOLIDAYS)) {
      expect([date, seeded.get(date)]).toEqual([date, name]);
    }
  });

  it('seeds no holiday the app does not know', () => {
    expect([...seeded.keys()].sort()).toEqual(Object.keys(SA_PUBLIC_HOLIDAYS).sort());
  });
});
