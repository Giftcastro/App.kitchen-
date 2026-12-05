/**
 * Chef's Choice: the dishes admins place on each rotation week, weekday and category
 * (migration v21). A customer sees the dishes for the delivery date they picked.
 *
 * Dish ids are cyc_<placement id>. create_checkout prices them from cycle_dishes and checks
 * the placement is on the delivery date's week and weekday.
 */

import { CycleDayDish, CycleDish, MenuCategory, MenuItem, Weekday } from '../types';

/** Holds the Chef's Choice add-ons read by checkout; not shown as a section. */
export const CHEFS_CHOICE_PARENT_CATEGORY_ID = 'cat_chefs_choice';

export const CHEFS_CHOICE_ID_PREFIX = 'cyc_';

const img = (id: string) => `https://images.unsplash.com/${id}?w=1200&auto=format&fit=crop&q=80`;

/** The original five sections, used only until the database categories load. */
export const CHEFS_CHOICE_SLOT_CATEGORIES: MenuCategory[] = [
  ['cat_chefs_main', 'MAIN MEAL OF THE DAY', 'photo-1504674900247-0877df9cc836'],
  ['cat_chefs_veg', 'VEGETARIAN MEAL OF THE DAY', 'photo-1540420773420-3366772f4999'],
  ['cat_chefs_healthy', 'HEALTHY MEAL OF THE DAY', 'photo-1547496502-affa22d38842'],
  ['cat_chefs_curry', 'CURRY OF THE DAY', 'photo-1565557623262-b51c2513a641'],
  ['cat_chefs_sandwich', 'GOURMET SANDWICH OF THE DAY', 'photo-1528735602780-2552fd46c7af'],
].map(([id, name, photo], i) => ({
  id,
  name,
  slug: id.replace(/^cat_/, '').replace(/_/g, '-'),
  menuType: 'chefs_choice' as const,
  heroImage: img(photo),
  displayOrder: i + 1,
  isActive: true,
  addOns: [],
}));

const WEEKDAYS: (Weekday | null)[] = [null, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', null];

/** Weekday name for a YYYY-MM-DD date, or null at weekends. */
export function weekdayOf(dateString: string): Weekday | null {
  const [y, m, d] = dateString.split('-').map(Number);
  if (!y || !m || !d) return null;
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * Chef's Choice categories in menu order, including hidden ones when `includeHidden`.
 * Falls back to the original five until the database categories have loaded.
 */
export function chefsChoiceCategories(categories: MenuCategory[], includeHidden = false): MenuCategory[] {
  const saved = categories.filter(
    (c) => c.menuType === 'chefs_choice' && c.id !== CHEFS_CHOICE_PARENT_CATEGORY_ID
  );
  const source = saved.length > 0 ? saved : CHEFS_CHOICE_SLOT_CATEGORIES;
  return source
    .filter((c) => includeHidden || c.isActive !== false)
    .map((c) => ({ ...c, heroImage: c.heroImage || CHEFS_CHOICE_SLOT_CATEGORIES.find((f) => f.id === c.id)?.heroImage || '' }))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
}

/** A library dish as a menu item for one placement. */
export function cycleDishToMenuItem(
  placement: CycleDayDish,
  dish: CycleDish,
  category?: MenuCategory,
  parentCategory?: MenuCategory
): MenuItem {
  const ownAddOns = category?.addOns || [];
  return {
    id: `${CHEFS_CHOICE_ID_PREFIX}${placement.id}`,
    categoryId: placement.categoryId,
    categoryName: category?.name,
    name: dish.name,
    description: dish.description,
    ingredients: dish.ingredients,
    dietaryTags: dish.dietaryTags,
    price: dish.priceRegular,
    prices: { standard: dish.priceRegular, large: dish.priceLarge },
    // Same rule as checkout: the category's add-ons, else the shared Chef's Choice ones.
    addOns: ownAddOns.length > 0 ? ownAddOns : parentCategory?.addOns || [],
    menuType: 'chefs_choice',
    isAvailable: dish.isAvailable,
    cycleDishId: dish.id,
  };
}

/**
 * The dishes customers can order for a delivery date: those placed on its rotation week and
 * weekday, in shown categories, not sold out or deleted. Weekends and unknown weeks give none.
 */
export function buildChefsChoiceDishes(
  weekId: number | null,
  dateString: string,
  placements: CycleDayDish[],
  dishes: CycleDish[],
  categories: MenuCategory[]
): MenuItem[] {
  const weekday = weekdayOf(dateString);
  if (!weekday || weekId == null) return [];

  const dishById = new Map(dishes.map((d) => [d.id, d]));
  const shown = chefsChoiceCategories(categories);
  const categoryOrder = new Map(shown.map((c, i) => [c.id, i]));
  const parent = categories.find((c) => c.id === CHEFS_CHOICE_PARENT_CATEGORY_ID);

  return placements
    .filter((p) => p.weekId === weekId && p.dayName === weekday && categoryOrder.has(p.categoryId))
    .sort(
      (a, b) =>
        (categoryOrder.get(a.categoryId) ?? 0) - (categoryOrder.get(b.categoryId) ?? 0) ||
        a.displayOrder - b.displayOrder
    )
    .flatMap((p) => {
      const dish = dishById.get(p.dishId);
      if (!dish || dish.isDeleted || !dish.isAvailable) return [];
      return [cycleDishToMenuItem(p, dish, shown.find((c) => c.id === p.categoryId), parent)];
    });
}

/**
 * The slot category (Main Meal, Curry ...) of a Chef's Choice order line. Order lines keep
 * only the dish (order_items.cycle_dish_id), and the category lives on its placement, so this
 * looks for the dish's placement on the delivery date's week and weekday, then any placement
 * of the dish. Lines from before v21 have no dish id and are matched by dish name.
 * Undefined when the dish is no longer placed anywhere.
 */
export function chefsChoiceCategoryIdForOrderLine(
  line: { cycleDishId?: string; name: string; deliveryDate?: string },
  weekId: number | null,
  placements: CycleDayDish[],
  dishes: CycleDish[]
): string | undefined {
  const lowerName = line.name.trim().toLowerCase();
  const dishIds = line.cycleDishId
    ? [line.cycleDishId]
    : dishes.filter((d) => d.name.trim().toLowerCase() === lowerName).map((d) => d.id);
  if (dishIds.length === 0) return undefined;

  const candidates = placements.filter((p) => dishIds.includes(p.dishId));
  if (candidates.length === 0) return undefined;

  const weekday = line.deliveryDate ? weekdayOf(line.deliveryDate) : null;
  const onTheDay = candidates.find((p) => p.weekId === weekId && p.dayName === weekday);
  return (onTheDay || candidates[0]).categoryId;
}
