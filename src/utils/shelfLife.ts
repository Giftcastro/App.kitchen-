/**
 * How long each kind of meal keeps, counted from its production day (agreed with the
 * kitchen, November 2026):
 *   - hot meals: 6 days
 *   - burgers and hot dogs: 2 days
 *   - sandwiches, wraps, salads and poke bowls: 3 days
 * A category that matches none of the lists gets the shortest life (2 days), so a new
 * cold category can never be labelled with a hot meal's 6 days by mistake. Add it to
 * the right list instead.
 */
export const SHELF_LIFE_DAYS = { hot: 6, burgerHotDog: 2, cold: 3, unknown: 2 } as const;

export type ShelfLifeGroup = keyof typeof SHELF_LIFE_DAYS;

const BURGER_HOT_DOG = ['BURGER', 'HOT DOG'];
const COLD = ['SANDWICH', 'WRAP', 'SALAD', 'POKE'];
const HOT = [
  'CYCLE',
  'CHEF',
  'CIAO ITALY',
  'FITNESS',
  'OCEAN',
  'PORK',
  'RAMEN',
  'SOUP',
  'STIR FRY',
  'VEGAN',
  'INDIA',
  'CURRY',
];

export function shelfLifeGroup(category?: string, menuType?: string): ShelfLifeGroup {
  const upper = (category || '').toUpperCase();
  if (BURGER_HOT_DOG.some((k) => upper.includes(k))) return 'burgerHotDog';
  if (COLD.some((k) => upper.includes(k))) return 'cold';
  if (HOT.some((k) => upper.includes(k))) return 'hot';
  // Chef's Choice dishes are the daily hot meal.
  if (!upper.trim() && menuType === 'chefs_choice') return 'hot';
  return 'unknown';
}

export function shelfLifeDays(category?: string, menuType?: string): number {
  return SHELF_LIFE_DAYS[shelfLifeGroup(category, menuType)];
}

/** The EAT BY day (YYYY-MM-DD) for a meal produced on `productionIso`. */
export function eatByIso(productionIso: string, category?: string, menuType?: string): string {
  const [y, m, d] = productionIso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + shelfLifeDays(category, menuType));
  return date.toISOString().slice(0, 10);
}
