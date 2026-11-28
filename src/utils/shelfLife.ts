import { getSouthAfricanHoliday } from '../data/holidays';

/**
 * Production and expiry ("EAT BY") dates per category, as set by the kitchen (client table,
 * 28 November 2026). Both are counted from the DELIVERY date:
 *
 *   Category                                   Produced             Expires (EAT BY)
 *   Salad Bar, Poke Bowl, Wraps, Sandwiches    delivery day         delivery + 2 days
 *   Ramen Bowls                                delivery day         delivery + 2 days
 *   Burgers, Hot Dogs, Sides & Sauces          delivery day         delivery + 1 day
 *   Stir-Fry, Ciao Italy, Fitness Meals,       day before delivery  delivery + 5 days
 *   Chef's Choice, Vegan Meals (hot and cold)
 *
 * Not on the client's table, treated as made-ahead hot meals until the kitchen says
 * otherwise: From the Ocean, Pork Specialities, Soups, Chef's Specialities, curries.
 *
 * A category that matches nothing gets the safest rule: made on the delivery day and eaten
 * by the next day. Add a new category to the right list instead of relying on that.
 *
 * "Day before delivery" is the previous working day (weekends and SA public holidays are
 * skipped), so a Monday delivery is produced on the Friday.
 */
export interface ShelfLifeRule {
  /** Working days before delivery that the meal is produced (0 = on the delivery day). */
  producedWorkingDaysBefore: 0 | 1;
  /** Calendar days after delivery that the meal must be eaten by. */
  eatWithinDaysOfDelivery: number;
}

export const SHELF_LIFE_RULES = {
  madeAhead: { producedWorkingDaysBefore: 1, eatWithinDaysOfDelivery: 5 },
  fresh: { producedWorkingDaysBefore: 0, eatWithinDaysOfDelivery: 2 },
  grill: { producedWorkingDaysBefore: 0, eatWithinDaysOfDelivery: 1 },
  unknown: { producedWorkingDaysBefore: 0, eatWithinDaysOfDelivery: 1 },
} as const satisfies Record<string, ShelfLifeRule>;

export type ShelfLifeGroup = keyof typeof SHELF_LIFE_RULES;

// Checked in this order. Vegan comes first because a vegan salad, poke bowl or sandwich
// follows the vegan rule (made the day before, 5 days), not the fresh one.
const KEYWORDS: [ShelfLifeGroup, string[]][] = [
  ['madeAhead', ['VEGAN']],
  ['grill', ['BURGER', 'HOT DOG', 'SIDE', 'SAUCE']],
  ['fresh', ['SANDWICH', 'WRAP', 'SALAD', 'POKE', 'RAMEN']],
  [
    'madeAhead',
    ['STIR FRY', 'STIR-FRY', 'STIRFRY', 'CIAO ITALY', 'FITNESS', 'CHEF', 'CYCLE', 'OCEAN', 'PORK', 'SOUP', 'INDIA', 'CURRY'],
  ],
];

export function shelfLifeGroup(category?: string, menuType?: string): ShelfLifeGroup {
  const upper = (category || '').toUpperCase().replace(/[’']/g, "'");
  for (const [group, words] of KEYWORDS) {
    if (words.some((w) => upper.includes(w))) return group;
  }
  // Chef's Choice (cycle menu) dishes have no category of their own.
  if (menuType === 'chefs_choice') return 'madeAhead';
  return 'unknown';
}

export function shelfLifeRule(category?: string, menuType?: string): ShelfLifeRule {
  return SHELF_LIFE_RULES[shelfLifeGroup(category, menuType)];
}

/** Days from delivery to EAT BY. */
export function shelfLifeDays(category?: string, menuType?: string): number {
  return shelfLifeRule(category, menuType).eatWithinDaysOfDelivery;
}

function parseIso(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isWorkingDay(date: Date): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6 && !getSouthAfricanHoliday(toIso(date));
}

/** The EAT BY day (YYYY-MM-DD) for a meal delivered on `deliveryIso`. */
export function eatByIso(deliveryIso: string, category?: string, menuType?: string): string {
  const date = parseIso(deliveryIso);
  date.setUTCDate(date.getUTCDate() + shelfLifeDays(category, menuType));
  return toIso(date);
}

/** The day (YYYY-MM-DD) the kitchen produces a meal delivered on `deliveryIso`. */
export function productionIso(deliveryIso: string, category?: string, menuType?: string): string {
  const date = parseIso(deliveryIso);
  let back = shelfLifeRule(category, menuType).producedWorkingDaysBefore;
  while (back > 0) {
    date.setUTCDate(date.getUTCDate() - 1);
    if (isWorkingDay(date)) back -= 1;
  }
  return toIso(date);
}

/** True when the meal is produced before its delivery day. */
export function isMadeAhead(category?: string, menuType?: string): boolean {
  return shelfLifeRule(category, menuType).producedWorkingDaysBefore > 0;
}
