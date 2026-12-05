/**
 * Dish options in Supabase (migration v24): option groups, their choices, and which groups
 * each dish has. Everyone signed in can read them; only admins can change them (the database
 * refuses anyone else). Errors carry the database's own message.
 */

import { supabase, isSupabaseConfigured } from '../config/supabase';
import { DishOptionLink, OptionChoice, OptionGroup } from '../types';
import { OptionsCatalog } from '../utils/menuOptions';

const fail = (error: { message?: string } | null, fallback: string): never => {
  throw new Error(error?.message || fallback);
};

/** Turns duplicate-name errors into words an admin understands. */
const friendly = (error: { message?: string; code?: string } | null, fallback: string): never => {
  if (error?.code === '23505' || /duplicate key/i.test(error?.message || '')) {
    throw new Error('That name is already used. Choose another name.');
  }
  if (/option_groups_counts/.test(error?.message || '')) {
    throw new Error('Check the numbers: at least 1 can be picked, at most 10, and the minimum cannot be above the maximum.');
  }
  if (/option_choices_price/.test(error?.message || '')) {
    throw new Error('The extra price must be from R0 to R500.');
  }
  return fail(error, fallback);
};

export const mapOptionChoice = (row: any): OptionChoice => ({
  id: row.id,
  groupId: row.group_id,
  name: row.name || '',
  priceDelta: Number(row.price_delta) || 0,
  isAvailable: row.is_available !== false,
  displayOrder: Number(row.display_order) || 0,
});

export const mapDishOptionLink = (row: any): DishOptionLink => ({
  id: row.id,
  menuItemId: row.menu_item_id || undefined,
  cycleDishId: row.cycle_dish_id || undefined,
  groupId: row.group_id,
  displayOrder: Number(row.display_order) || 0,
});

/** The whole options catalog in one round trip. Null when offline or before v24. */
export async function fetchOptionsCatalogFromDb(): Promise<OptionsCatalog | null> {
  if (!isSupabaseConfigured()) return null;
  const [groups, choices, links] = await Promise.all([
    supabase.from('option_groups').select('*').order('name'),
    supabase.from('option_choices').select('*').order('display_order').order('name'),
    supabase.from('dish_option_groups').select('*').order('display_order'),
  ]);
  if (groups.error || !groups.data) return null;
  const allChoices = (choices.data || []).map(mapOptionChoice);
  return {
    groups: groups.data.map(
      (row: any): OptionGroup => ({
        id: row.id,
        name: row.name || '',
        minChoices: Number(row.min_choices) || 0,
        maxChoices: Number(row.max_choices) || 1,
        isActive: row.is_active !== false,
        choices: allChoices.filter((c) => c.groupId === row.id),
      })
    ),
    links: (links.data || []).map(mapDishOptionLink),
  };
}

export interface OptionGroupInput {
  name: string;
  minChoices: number;
  maxChoices: number;
  isActive: boolean;
}

export async function createOptionGroupInDb(input: OptionGroupInput): Promise<string> {
  const { data, error } = await supabase
    .from('option_groups')
    .insert({ name: input.name.trim(), min_choices: input.minChoices, max_choices: input.maxChoices, is_active: input.isActive })
    .select('id')
    .single();
  if (error || !data) friendly(error, 'The option group was not added.');
  return (data as any).id;
}

export async function updateOptionGroupInDb(id: string, input: Partial<OptionGroupInput>): Promise<void> {
  const row: Record<string, unknown> = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.minChoices !== undefined) row.min_choices = input.minChoices;
  if (input.maxChoices !== undefined) row.max_choices = input.maxChoices;
  if (input.isActive !== undefined) row.is_active = input.isActive;
  const { data, error } = await supabase.from('option_groups').update(row).eq('id', id).select('id');
  if (error || !data || data.length !== 1) friendly(error, 'The option group was not saved.');
}

/** Removes the group from every dish too. Orders already placed keep what was chosen. */
export async function deleteOptionGroupInDb(id: string): Promise<void> {
  const { data, error } = await supabase.from('option_groups').delete().eq('id', id).select('id');
  if (error || !data || data.length !== 1) fail(error, 'The option group was not deleted.');
}

export interface OptionChoiceInput {
  name: string;
  priceDelta: number;
  isAvailable: boolean;
  displayOrder: number;
}

export async function createOptionChoiceInDb(groupId: string, input: OptionChoiceInput): Promise<string> {
  const { data, error } = await supabase
    .from('option_choices')
    .insert({
      group_id: groupId,
      name: input.name.trim(),
      price_delta: input.priceDelta,
      is_available: input.isAvailable,
      display_order: input.displayOrder,
    })
    .select('id')
    .single();
  if (error || !data) friendly(error, 'The choice was not added.');
  return (data as any).id;
}

export async function updateOptionChoiceInDb(id: string, input: Partial<OptionChoiceInput>): Promise<void> {
  const row: Record<string, unknown> = {};
  if (input.name !== undefined) row.name = input.name.trim();
  if (input.priceDelta !== undefined) row.price_delta = input.priceDelta;
  if (input.isAvailable !== undefined) row.is_available = input.isAvailable;
  if (input.displayOrder !== undefined) row.display_order = input.displayOrder;
  const { data, error } = await supabase.from('option_choices').update(row).eq('id', id).select('id');
  if (error || !data || data.length !== 1) friendly(error, 'The choice was not saved.');
}

export async function deleteOptionChoiceInDb(id: string): Promise<void> {
  const { data, error } = await supabase.from('option_choices').delete().eq('id', id).select('id');
  if (error || !data || data.length !== 1) fail(error, 'The choice was not deleted.');
}

/** Sets which option groups a dish has, in this order. Give a menu item id or a cycle dish id. */
export async function setDishOptionGroupsInDb(
  dish: { menuItemId?: string; cycleDishId?: string },
  groupIds: string[]
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_dish_option_groups', {
    p_menu_item_id: dish.menuItemId ?? null,
    p_cycle_dish_id: dish.cycleDishId ?? null,
    p_group_ids: groupIds,
  });
  if (error) fail(error, "The dish's options were not saved.");
}
