/**
 * Reorder: which lines of a past order can be ordered again, and what they cost today.
 *
 * A line maps to the menu only through its database id (order_items.menu_item_id). Names are
 * never used: the menu is being renamed and some names repeat across categories. A line that
 * no longer maps, or whose dish or category is switched off, cannot be reordered.
 * Prices, add-ons and choices (such as the bread) always come from today's menu, never from
 * the old order. A meal whose choices no longer fit the menu must be ordered from the menu.
 */

import { CartItem, MenuAddOn, MenuCategory, MenuItem, SelectedOption } from '../types';
import { EMPTY_OPTIONS_CATALOG, OptionsCatalog, checkChoices, groupsForDish, selectedOptionsFor } from './menuOptions';

export type ReorderBlock =
  | 'chefs_choice' // served on one rotation day only
  | 'not_on_menu' // the dish no longer exists (or was never linked)
  | 'unavailable' // sold out or switched off by an admin
  | 'category_hidden' // its category is hidden from customers
  | 'size_unavailable' // ordered large, which is no longer offered
  | 'choices_changed'; // its choices (e.g. bread) are no longer offered, or a new one is required

export const REORDER_BLOCK_LABEL: Record<ReorderBlock, string> = {
  chefs_choice: "Chef's Choice: that day only",
  not_on_menu: 'No longer on the menu',
  unavailable: 'Currently unavailable',
  category_hidden: 'Currently unavailable',
  size_unavailable: 'Large size no longer offered',
  choices_changed: 'Choices changed: order it from the menu',
};

export type ReorderLine =
  | { ok: true; line: CartItem; menuItem: MenuItem; addOns: MenuAddOn[]; droppedAddOns: string[]; options: SelectedOption[] }
  | { ok: false; line: CartItem; reason: ReorderBlock };

/** True for Chef's Choice lines, from any version of the app. */
export function isChefsChoiceLine(line: CartItem): boolean {
  const m = line.menuItem;
  if (!m) return false;
  return (
    m.menuType === 'chefs_choice' ||
    m.categoryId === 'cat_chefs_choice' ||
    (typeof m.id === 'string' && (m.id.startsWith('chef_') || m.id.startsWith('cyc_')))
  );
}

export function resolveReorderLine(
  line: CartItem,
  menuItems: MenuItem[],
  categories: MenuCategory[],
  optionsCatalog: OptionsCatalog = EMPTY_OPTIONS_CATALOG
): ReorderLine {
  if (isChefsChoiceLine(line)) return { ok: false, line, reason: 'chefs_choice' };

  const live = menuItems.find((m) => m.id === line.menuItem?.id && m.menuType === 'standard');
  if (!live) return { ok: false, line, reason: 'not_on_menu' };
  if (live.isAvailable === false) return { ok: false, line, reason: 'unavailable' };
  const category = categories.find((c) => c.id === live.categoryId);
  if (category && category.isActive === false) return { ok: false, line, reason: 'category_hidden' };
  if (line.size === 'large' && !live.prices?.large) return { ok: false, line, reason: 'size_unavailable' };

  const offered = new Map((live.addOns || []).map((a) => [a.name, a]));
  const addOns: MenuAddOn[] = [];
  const droppedAddOns: string[] = [];
  for (const a of line.selectedAddOns || []) {
    const current = offered.get(a.name);
    if (current) addOns.push(current);
    else droppedAddOns.push(a.name);
  }

  // The same choices again, checked against today's options for the dish. Never guessed.
  const groups = groupsForDish(live, optionsCatalog);
  const choiceIds = (line.selectedOptions || [])
    .map((o) => o.choiceId)
    .filter((id) => groups.some((g) => g.choices.some((c) => c.id === id)));
  if (groups.length > 0 && !checkChoices(groups, choiceIds, live.name).ok) {
    return { ok: false, line, reason: 'choices_changed' };
  }
  return { ok: true, line, menuItem: live, addOns, droppedAddOns, options: selectedOptionsFor(groups, choiceIds) };
}

export const resolveReorder = (
  lines: CartItem[],
  menuItems: MenuItem[],
  categories: MenuCategory[],
  optionsCatalog: OptionsCatalog = EMPTY_OPTIONS_CATALOG
): ReorderLine[] => lines.map((l) => resolveReorderLine(l, menuItems, categories, optionsCatalog));
