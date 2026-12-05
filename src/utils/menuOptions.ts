// Dish options such as the type of bread (migration v24). The same rules as checkout:
//   - only active groups attached to the dish count, in the dish's order;
//   - a required group (minChoices >= 1) must be answered with available choices;
//   - no more than maxChoices per group, no choice twice, no choice from another dish;
//   - each choice's extra price comes from the menu, never from the cart.
// The server applies these again at checkout; this keeps the app from sending a cart it
// would refuse, and tells the customer exactly what is missing.

import { CartItem, DishOptionLink, MenuItem, OptionChoice, OptionGroup, SelectedOption } from '../types';

export interface OptionsCatalog {
  groups: OptionGroup[];
  links: DishOptionLink[];
}

export const EMPTY_OPTIONS_CATALOG: OptionsCatalog = { groups: [], links: [] };

const byOrderThenName = <T extends { displayOrder: number; name: string }>(a: T, b: T) =>
  a.displayOrder - b.displayOrder || a.name.localeCompare(b.name);

/** True when the link belongs to this dish (a menu item, or the cycle dish behind a Chef's Choice line). */
export function linkIsForDish(link: DishOptionLink, dish: Pick<MenuItem, 'id' | 'cycleDishId' | 'menuType'>): boolean {
  if (dish.cycleDishId) return link.cycleDishId === dish.cycleDishId;
  return dish.menuType !== 'chefs_choice' && link.menuItemId === dish.id;
}

/** The active option groups a dish asks for, in the dish's order, choices in their order. */
export function groupsForDish(
  dish: Pick<MenuItem, 'id' | 'cycleDishId' | 'menuType'> | null | undefined,
  catalog: OptionsCatalog
): OptionGroup[] {
  if (!dish) return [];
  const groupsById = new Map(catalog.groups.map((g) => [g.id, g]));
  return catalog.links
    .filter((l) => linkIsForDish(l, dish))
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((l) => groupsById.get(l.groupId))
    .filter((g): g is OptionGroup => !!g && g.isActive)
    .map((g) => ({ ...g, choices: [...g.choices].sort(byOrderThenName) }));
}

/** "Required · choose 1", "Optional · up to 2", "Required · choose 1 to 3". */
export function groupRuleText(group: Pick<OptionGroup, 'minChoices' | 'maxChoices'>): string {
  const { minChoices: min, maxChoices: max } = group;
  if (min === 0) return max === 1 ? 'Optional · choose 1' : `Optional · up to ${max}`;
  if (min === max) return `Required · choose ${min}`;
  return `Required · choose ${min} to ${max}`;
}

export interface OptionCheck {
  ok: boolean;
  /** One message per problem, ready to show the customer. */
  problems: string[];
  /** Group id -> message, for showing next to each group. */
  byGroup: Record<string, string>;
}

/** Checks a set of chosen choice ids against a dish's groups, as checkout does. */
export function checkChoices(groups: OptionGroup[], choiceIds: string[], dishName = 'this meal'): OptionCheck {
  const problems: string[] = [];
  const byGroup: Record<string, string> = {};
  const choiceGroup = new Map<string, { group: OptionGroup; choice: OptionChoice }>();
  for (const group of groups) for (const choice of group.choices) choiceGroup.set(choice.id, { group, choice });

  if (new Set(choiceIds).size !== choiceIds.length) problems.push('The same choice was picked twice.');
  if (choiceIds.some((id) => !choiceGroup.get(id)?.choice.isAvailable)) {
    problems.push(`A choice for ${dishName} is no longer available. Please choose again.`);
  }

  for (const group of groups) {
    const picked = choiceIds.filter((id) => choiceGroup.get(id)?.group.id === group.id).length;
    const available = group.choices.filter((c) => c.isAvailable).length;
    let message = '';
    if (group.minChoices > 0 && available < group.minChoices) {
      message = `No ${group.name.toLowerCase()} choices are available right now.`;
    } else if (picked < group.minChoices) {
      message = group.minChoices === 1 ? `Choose your ${group.name.toLowerCase()}.` : `Choose at least ${group.minChoices}.`;
    } else if (picked > group.maxChoices) {
      message = `Choose no more than ${group.maxChoices}.`;
    }
    if (message) {
      byGroup[group.id] = message;
      problems.push(`${group.name}: ${message}`);
    }
  }
  return { ok: problems.length === 0, problems, byGroup };
}

/** True when every required group still has enough available choices to be answered. */
export function canBeOrderedWithOptions(groups: OptionGroup[]): boolean {
  return groups.every((g) => g.minChoices === 0 || g.choices.filter((c) => c.isAvailable).length >= g.minChoices);
}

/** The chosen options in the dish's group order, with today's names and prices. */
export function selectedOptionsFor(groups: OptionGroup[], choiceIds: string[]): SelectedOption[] {
  const chosen = new Set(choiceIds);
  const out: SelectedOption[] = [];
  for (const group of groups) {
    for (const choice of group.choices) {
      if (chosen.has(choice.id)) {
        out.push({ groupId: group.id, group: group.name, choiceId: choice.id, choice: choice.name, price: choice.priceDelta });
      }
    }
  }
  return out;
}

export const optionsPrice = (selected: SelectedOption[] | undefined): number =>
  (selected || []).reduce((sum, o) => sum + (Number(o.price) || 0), 0);

/** Identifies a set of choices: two sandwiches on different bread are separate cart lines. */
export const optionsKey = (selected: SelectedOption[] | undefined): string =>
  (selected || []).map((o) => o.choiceId).sort().join('|');

/** "Bread: Brown · Extras: Cheese, Avo" for carts, orders, invoices and kitchen sheets. */
export function describeOptions(selected: SelectedOption[] | undefined): string {
  const groups: { name: string; choices: string[] }[] = [];
  for (const o of selected || []) {
    const existing = groups.find((g) => g.name === o.group);
    if (existing) existing.choices.push(o.choice);
    else groups.push({ name: o.group, choices: [o.choice] });
  }
  return groups.map((g) => `${g.name}: ${g.choices.join(', ')}`).join(' · ');
}

/** A cart line whose options no longer match the menu (changed since it was added). */
export function cartLineOptionProblem(line: CartItem, catalog: OptionsCatalog): string | null {
  const groups = groupsForDish(line.menuItem, catalog);
  const ids = (line.selectedOptions || []).map((o) => o.choiceId);
  if (groups.length === 0 && ids.length === 0) return null;
  const check = checkChoices(groups, ids, line.menuItem.name);
  if (!check.ok) return check.problems[0];
  const current = selectedOptionsFor(groups, ids);
  if (optionsPrice(current) !== optionsPrice(line.selectedOptions)) {
    return 'The price of a choice has changed. Remove this meal and add it again.';
  }
  return null;
}
