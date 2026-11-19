/**
 * Chef's Choice cycle and dietary tags in Supabase (migration v21).
 *
 * Reads are open to everyone. Every write is checked by the database: only admins, and a
 * week's dishes per day only while customers cannot see that week yet. Errors carry the
 * database's own message so the admin sees why something was refused.
 */

import { supabase, isSupabaseConfigured } from '../config/supabase';
import { CycleDayDish, CycleDish, CycleWeek, DietaryTagDef, Weekday } from '../types';
import { CycleScheduleEntry } from '../utils/cycleWeek';

export interface CycleMenuSnapshot {
  weeks: CycleWeek[];
  schedule: CycleScheduleEntry[];
  dishes: CycleDish[];
  placements: CycleDayDish[];
  dietaryTags: DietaryTagDef[];
}

/** Turns a Supabase error into one the admin can act on. */
const fail = (error: { message?: string } | null, fallback: string): never => {
  throw new Error(error?.message || fallback);
};

const toNumber = (value: unknown): number | undefined =>
  value === null || value === undefined || value === '' ? undefined : Number(value);

export const mapCycleWeek = (row: any): CycleWeek => ({
  id: Number(row.id),
  position: Number(row.position),
  title: row.title || '',
  description: row.description || '',
  isActive: row.is_active !== false,
});

export const mapCycleDish = (row: any): CycleDish => ({
  id: row.id,
  name: row.name || '',
  description: row.description || '',
  ingredients: row.ingredients || '',
  dietaryTags: Array.isArray(row.dietary_tags) ? row.dietary_tags : [],
  priceRegular: Number(row.price_regular),
  priceLarge: toNumber(row.price_large),
  isAvailable: row.is_available !== false,
  isDeleted: row.is_deleted === true,
});

export const mapPlacement = (row: any): CycleDayDish => ({
  id: row.id,
  weekId: Number(row.week_id),
  dayName: row.day_name,
  categoryId: row.category_id,
  dishId: row.dish_id,
  displayOrder: Number(row.display_order) || 0,
});

export const mapDietaryTag = (row: any): DietaryTagDef => ({
  id: row.id,
  name: row.name,
  displayOrder: Number(row.display_order) || 0,
  isActive: row.is_active !== false,
});

/** Everything the menu and the admin editor need, in one round trip. Null if offline or before v21. */
export async function fetchCycleMenuFromDb(): Promise<CycleMenuSnapshot | null> {
  if (!isSupabaseConfigured()) return null;
  const [weeks, schedule, dishes, placements, tags] = await Promise.all([
    supabase.from('cycle_weeks').select('*').order('position').order('id'),
    supabase.from('cycle_schedule').select('starts_on, week_number').order('starts_on'),
    supabase.from('cycle_dishes').select('*').order('name'),
    supabase.from('cycle_day_dishes').select('*'),
    supabase.from('dietary_tags').select('*').order('display_order').order('name'),
  ]);
  // cycle_weeks is new in v21; without it the database has not been updated yet.
  if (weeks.error || !weeks.data) return null;
  return {
    weeks: weeks.data.map(mapCycleWeek),
    schedule: (schedule.data || []).map((r: any) => ({ startsOn: r.starts_on, weekNumber: Number(r.week_number) })),
    dishes: (dishes.data || []).map(mapCycleDish),
    placements: (placements.data || []).map(mapPlacement),
    dietaryTags: (tags.data || []).map(mapDietaryTag),
  };
}

// ---------------------------------------------------------------------------
// Weeks (database functions: they pin the weeks customers can see before changing anything)
// ---------------------------------------------------------------------------

/** Returns the Monday (YYYY-MM-DD) the change applies from. */
async function callWeekFunction(name: string, args: Record<string, unknown>, fallback: string): Promise<string> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) fail(error, fallback);
  return data == null ? '' : String(data);
}

export const setNextCycleWeekInDb = (weekId: number) =>
  callWeekFunction('admin_set_cycle_week', { p_week: weekId }, 'The week could not be scheduled.');

export const removeCycleWeekInDb = (weekId: number) =>
  callWeekFunction('admin_remove_cycle_week', { p_week: weekId }, 'The week could not be removed.');

export const moveCycleWeekInDb = (weekId: number, direction: -1 | 1) =>
  callWeekFunction('admin_move_cycle_week', { p_week: weekId, p_direction: direction }, 'The week could not be moved.');

export async function addCycleWeekInDb(title: string, description: string, copyFromWeekId?: number): Promise<number> {
  const { data, error } = await supabase.rpc('admin_add_cycle_week', {
    p_title: title,
    p_description: description,
    p_copy_from: copyFromWeekId ?? null,
  });
  if (error || data == null) fail(error, 'The week could not be added.');
  return Number(data);
}

export async function updateCycleWeekDetailsInDb(weekId: number, title: string, description: string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_cycle_week', {
    p_week: weekId,
    p_title: title,
    p_description: description,
  });
  if (error) fail(error, 'The week could not be saved.');
}

// ---------------------------------------------------------------------------
// Dishes
// ---------------------------------------------------------------------------

export type CycleDishInput = Omit<CycleDish, 'id' | 'isDeleted'>;

const dishRow = (dish: Partial<CycleDishInput>) => {
  const row: Record<string, unknown> = {};
  if (dish.name !== undefined) row.name = dish.name.trim();
  if (dish.description !== undefined) row.description = dish.description.trim();
  if (dish.ingredients !== undefined) row.ingredients = dish.ingredients.trim();
  if (dish.dietaryTags !== undefined) row.dietary_tags = dish.dietaryTags;
  if (dish.priceRegular !== undefined) row.price_regular = dish.priceRegular;
  if ('priceLarge' in dish) row.price_large = dish.priceLarge ?? null;
  if (dish.isAvailable !== undefined) row.is_available = dish.isAvailable;
  return row;
};

export async function addCycleDishInDb(dish: CycleDishInput): Promise<CycleDish> {
  const { data, error } = await supabase.from('cycle_dishes').insert(dishRow(dish)).select('*').single();
  if (error || !data) fail(error, 'The dish could not be added.');
  return mapCycleDish(data);
}

export async function updateCycleDishInDb(id: string, updates: Partial<CycleDishInput>): Promise<void> {
  const { data, error } = await supabase.from('cycle_dishes').update(dishRow(updates)).eq('id', id).select('id');
  if (error) fail(error, 'The dish could not be saved.');
  if (!data || data.length !== 1) fail(null, 'The dish could not be saved. Only admins can edit dishes.');
}

/** Deleted dishes disappear from the menu and the editor; past orders keep their copy. */
export async function deleteCycleDishInDb(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('cycle_dishes')
    .update({ is_deleted: true, is_available: false })
    .eq('id', id)
    .select('id');
  if (error) fail(error, 'The dish could not be deleted.');
  if (!data || data.length !== 1) fail(null, 'The dish could not be deleted. Only admins can delete dishes.');
}

// ---------------------------------------------------------------------------
// Dishes per day (refused by the database for weeks customers can already see)
// ---------------------------------------------------------------------------

export async function placeCycleDishInDb(
  weekId: number,
  dayName: Weekday,
  categoryId: string,
  dishId: string,
  displayOrder: number
): Promise<CycleDayDish> {
  const { data, error } = await supabase
    .from('cycle_day_dishes')
    .insert({ week_id: weekId, day_name: dayName, category_id: categoryId, dish_id: dishId, display_order: displayOrder })
    .select('*')
    .single();
  if (error || !data) {
    if (error?.code === '23505') fail(null, 'That dish is already on this day in this category.');
    fail(error, 'The dish could not be added to this day.');
  }
  return mapPlacement(data);
}

export async function removeCycleDishPlacementInDb(placementId: string): Promise<void> {
  const { data, error } = await supabase.from('cycle_day_dishes').delete().eq('id', placementId).select('id');
  if (error) fail(error, 'The dish could not be removed from this day.');
  if (!data || data.length !== 1) fail(null, 'The dish could not be removed. Only admins can change the cycle.');
}

// ---------------------------------------------------------------------------
// Dietary tags (renaming or deleting one updates every dish that has it)
// ---------------------------------------------------------------------------

export async function addDietaryTagInDb(name: string, displayOrder: number): Promise<DietaryTagDef> {
  const { data, error } = await supabase
    .from('dietary_tags')
    .insert({ name: name.trim(), display_order: displayOrder })
    .select('*')
    .single();
  if (error || !data) {
    if (error?.code === '23505') fail(null, `"${name.trim()}" is already in the list.`);
    fail(error, 'The tag could not be added.');
  }
  return mapDietaryTag(data);
}

export async function updateDietaryTagInDb(
  id: string,
  updates: { name?: string; isActive?: boolean }
): Promise<void> {
  const row: Record<string, unknown> = {};
  if (updates.name !== undefined) row.name = updates.name.trim();
  if (updates.isActive !== undefined) row.is_active = updates.isActive;
  const { data, error } = await supabase.from('dietary_tags').update(row).eq('id', id).select('id');
  if (error) {
    if (error.code === '23505') fail(null, `"${updates.name?.trim()}" is already in the list.`);
    fail(error, 'The tag could not be saved.');
  }
  if (!data || data.length !== 1) fail(null, 'The tag could not be saved. Only admins can edit tags.');
}

export async function deleteDietaryTagInDb(id: string): Promise<void> {
  const { data, error } = await supabase.from('dietary_tags').delete().eq('id', id).select('id');
  if (error) fail(error, 'The tag could not be deleted.');
  if (!data || data.length !== 1) fail(null, 'The tag could not be deleted. Only admins can edit tags.');
}
