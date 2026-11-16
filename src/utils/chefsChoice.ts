/**
 * Chef's Choice: five daily slots, each shown as its own category with one dish.
 *
 * Dish ids keep the format chef_<week>_<Weekday>_<slot>; create_checkout prices them,
 * names them from cycle_day_plans and checks the week matches the delivery date.
 */

import { CycleDayPlan, CycleWeekPlan, DietaryTag, MenuCategory, MenuItem } from '../types';

export const CHEFS_CHOICE_PRICE = 80.0;

/** Holds the Chef's Choice add-ons read by checkout; not shown as a section. */
export const CHEFS_CHOICE_PARENT_CATEGORY_ID = 'cat_chefs_choice';

type SlotField = keyof Omit<CycleDayPlan, 'day'>;

export interface ChefsChoiceSlot {
  key: 'main' | 'veg' | 'healthy' | 'curry' | 'sandwich';
  field: SlotField;
  categoryId: string;
  categoryName: string;
  dishName: string;
  ingredients: string;
  dietaryTags: DietaryTag[];
  fallbackImage: string;
}

const img = (id: string) => `https://images.unsplash.com/${id}?w=1200&auto=format&fit=crop&q=80`;

export const CHEFS_CHOICE_SLOTS: ChefsChoiceSlot[] = [
  {
    key: 'main',
    field: 'main_meal',
    categoryId: 'cat_chefs_main',
    categoryName: 'MAIN MEAL OF THE DAY',
    dishName: 'Chef’s Main Meal of the Day',
    ingredients: 'Chef’s daily prepared ingredients, fresh seasonings & garnishes',
    dietaryTags: ['Halaal'],
    fallbackImage: img('photo-1504674900247-0877df9cc836'),
  },
  {
    key: 'veg',
    field: 'vegetarian_meal',
    categoryId: 'cat_chefs_veg',
    categoryName: 'VEGETARIAN MEAL OF THE DAY',
    dishName: 'Chef’s Vegetarian Meal of the Day',
    ingredients: 'Farm-fresh vegetables, pulses, cheeses & herbs',
    dietaryTags: ['Vegetarian'],
    fallbackImage: img('photo-1540420773420-3366772f4999'),
  },
  {
    key: 'healthy',
    field: 'healthy_meal',
    categoryId: 'cat_chefs_healthy',
    categoryName: 'HEALTHY MEAL OF THE DAY',
    dishName: 'Chef’s Health Meal of the Day',
    ingredients: 'Lean proteins, whole grains, steamed greens & superfoods',
    dietaryTags: ['Low Carb', 'Gluten-Free'],
    fallbackImage: img('photo-1547496502-affa22d38842'),
  },
  {
    key: 'curry',
    field: 'curry_of_the_day',
    categoryId: 'cat_chefs_curry',
    categoryName: 'CURRY OF THE DAY',
    dishName: 'Curry of the Day',
    ingredients: 'Slow-simmered spices, aromatic curry gravy, steamed rice & traditional sambals',
    dietaryTags: ['Halaal'],
    fallbackImage: img('photo-1565557623262-b51c2513a641'),
  },
  {
    key: 'sandwich',
    field: 'gourmet_sandwich',
    categoryId: 'cat_chefs_sandwich',
    categoryName: 'GOURMET SANDWICH OF THE DAY',
    dishName: 'Gourmet Sandwich of the Day',
    ingredients: 'Artisan freshly baked bread, premium fillings, gourmet relishes & crisp greens',
    dietaryTags: [],
    fallbackImage: img('photo-1528735602780-2552fd46c7af'),
  },
];

/** The slot categories as menu categories, used until the database ones load. */
export const CHEFS_CHOICE_SLOT_CATEGORIES: MenuCategory[] = CHEFS_CHOICE_SLOTS.map((slot, i) => ({
  id: slot.categoryId,
  name: slot.categoryName,
  slug: slot.categoryId.replace(/^cat_/, '').replace(/_/g, '-'),
  menuType: 'chefs_choice',
  heroImage: slot.fallbackImage,
  displayOrder: i + 1,
  isActive: true,
  addOns: [],
}));

type Weekday = CycleDayPlan['day'];
const WEEKDAYS: (Weekday | null)[] = [null, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', null];

/** Weekday name for a YYYY-MM-DD date, or null at weekends. */
export function weekdayOf(dateString: string): Weekday | null {
  const [y, m, d] = dateString.split('-').map(Number);
  if (!y || !m || !d) return null;
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * The day's Chef's Choice dishes for a rotation week, one per slot, in slot order.
 * Empty slots (no dish planned) and weekends return nothing.
 */
export function buildChefsChoiceDishes(
  weekNumber: number,
  dateString: string,
  plans: CycleWeekPlan[]
): MenuItem[] {
  const weekday = weekdayOf(dateString);
  if (!weekday) return [];
  const dayPlan = plans.find((w) => w.week === weekNumber)?.days.find((d) => d.day === weekday);
  if (!dayPlan) return [];

  return CHEFS_CHOICE_SLOTS.filter((slot) => (dayPlan[slot.field] || '').trim().length > 0).map((slot) => ({
    id: `chef_${weekNumber}_${weekday}_${slot.key}`,
    categoryId: slot.categoryId,
    categoryName: slot.categoryName,
    name: slot.dishName,
    description: dayPlan[slot.field].trim(),
    ingredients: slot.ingredients,
    dietaryTags: slot.dietaryTags,
    price: CHEFS_CHOICE_PRICE,
    prices: { standard: CHEFS_CHOICE_PRICE },
    menuType: 'chefs_choice',
    isAvailable: true,
  }));
}

/**
 * The slot categories to show, in order: the database rows when present (so admins can
 * change names and images), otherwise the built-in defaults.
 */
export function chefsChoiceCategories(categories: MenuCategory[]): MenuCategory[] {
  return CHEFS_CHOICE_SLOT_CATEGORIES.flatMap((fallback) => {
    const saved = categories.find((c) => c.id === fallback.id);
    if (!saved) return [fallback];
    if (saved.isActive === false) return [];
    return [{ ...saved, heroImage: saved.heroImage || fallback.heroImage }];
  }).sort((a, b) => a.displayOrder - b.displayOrder);
}
