import { CycleDayDish, CycleDish, MenuCategory } from '../../types';
import {
  CHEFS_CHOICE_SLOT_CATEGORIES,
  buildChefsChoiceDishes,
  chefsChoiceCategories,
  chefsChoiceCategoryIdForOrderLine,
  weekdayOf,
} from '../chefsChoice';

const cat = (id: string, order: number, extra: Partial<MenuCategory> = {}): MenuCategory => ({
  id,
  name: id.toUpperCase(),
  slug: id,
  menuType: 'chefs_choice',
  heroImage: `https://img/${id}`,
  displayOrder: order,
  isActive: true,
  addOns: [],
  ...extra,
});

const dish = (id: string, extra: Partial<CycleDish> = {}): CycleDish => ({
  id,
  name: `Dish ${id}`,
  description: `About ${id}`,
  ingredients: 'Things',
  dietaryTags: ['Halaal'],
  priceRegular: 85,
  isAvailable: true,
  isDeleted: false,
  ...extra,
});

const place = (id: string, weekId: number, dayName: CycleDayDish['dayName'], categoryId: string, dishId: string, displayOrder = 1): CycleDayDish => ({
  id,
  weekId,
  dayName,
  categoryId,
  dishId,
  displayOrder,
});

const CATEGORIES = [
  cat('cat_curry', 2),
  cat('cat_main', 1),
  cat('cat_hidden', 3, { isActive: false }),
  cat('cat_chefs_choice', 0, { addOns: [{ name: 'Extra Rice', price: 15 }] }),
  { ...cat('cat_salads', 1), menuType: 'standard' as const },
];
const DISHES = [dish('a', { priceLarge: 110 }), dish('b'), dish('c', { isAvailable: false }), dish('d', { isDeleted: true }), dish('e')];
const PLACEMENTS = [
  place('p1', 3, 'Monday', 'cat_curry', 'a'),
  place('p2', 3, 'Monday', 'cat_main', 'b', 2),
  place('p3', 3, 'Monday', 'cat_main', 'e', 1),
  place('p4', 3, 'Monday', 'cat_main', 'c'),
  place('p5', 3, 'Monday', 'cat_main', 'd'),
  place('p6', 3, 'Monday', 'cat_hidden', 'b'),
  place('p7', 3, 'Tuesday', 'cat_main', 'b'),
  place('p8', 4, 'Monday', 'cat_main', 'b'),
];

describe('chefsChoice', () => {
  it('maps dates to weekdays, with none at weekends', () => {
    expect(weekdayOf('2026-11-23')).toBe('Monday');
    expect(weekdayOf('2026-11-27')).toBe('Friday');
    expect(weekdayOf('2026-11-28')).toBeNull();
    expect(weekdayOf('bad')).toBeNull();
  });

  it('builds the dishes placed on the week and weekday, priced from each dish', () => {
    const items = buildChefsChoiceDishes(3, '2026-11-23', PLACEMENTS, DISHES, CATEGORIES);
    expect(items.map((i) => i.id)).toEqual(['cyc_p3', 'cyc_p2', 'cyc_p1']); // category order, then display order
    const curry = items.find((i) => i.id === 'cyc_p1')!;
    expect(curry).toMatchObject({
      name: 'Dish a',
      description: 'About a',
      price: 85,
      prices: { standard: 85, large: 110 },
      menuType: 'chefs_choice',
      categoryId: 'cat_curry',
      dietaryTags: ['Halaal'],
    });
  });

  it('uses the shared Chef\'s Choice add-ons when a category has none, like checkout', () => {
    const [first] = buildChefsChoiceDishes(3, '2026-11-23', PLACEMENTS, DISHES, CATEGORIES);
    expect(first.addOns).toEqual([{ name: 'Extra Rice', price: 15 }]);
  });

  it('leaves out sold-out, deleted dishes and hidden categories', () => {
    const ids = buildChefsChoiceDishes(3, '2026-11-23', PLACEMENTS, DISHES, CATEGORIES).map((i) => i.id);
    expect(ids).not.toContain('cyc_p4');
    expect(ids).not.toContain('cyc_p5');
    expect(ids).not.toContain('cyc_p6');
  });

  it('returns nothing for weekends, unknown weeks or other weeks', () => {
    expect(buildChefsChoiceDishes(3, '2026-11-28', PLACEMENTS, DISHES, CATEGORIES)).toEqual([]);
    expect(buildChefsChoiceDishes(null, '2026-11-23', PLACEMENTS, DISHES, CATEGORIES)).toEqual([]);
    expect(buildChefsChoiceDishes(5, '2026-11-23', PLACEMENTS, DISHES, CATEGORIES)).toEqual([]);
  });

  it('lists Chef\'s Choice categories in order, without the add-ons holder or standard ones', () => {
    expect(chefsChoiceCategories(CATEGORIES).map((c) => c.id)).toEqual(['cat_main', 'cat_curry']);
    expect(chefsChoiceCategories(CATEGORIES, true).map((c) => c.id)).toEqual(['cat_main', 'cat_curry', 'cat_hidden']);
  });

  it('falls back to the original five sections until categories load', () => {
    expect(chefsChoiceCategories([])).toEqual(CHEFS_CHOICE_SLOT_CATEGORIES);
  });
});

describe("Chef's Choice order line category", () => {
  const placements = [
    place('q1', 3, 'Monday', 'cat_curry', 'a'),
    place('q2', 4, 'Tuesday', 'cat_main', 'a'),
    place('q3', 3, 'Monday', 'cat_main', 'b'),
  ];

  it("uses the dish's placement on the delivery day's week and weekday", () => {
    const line = { cycleDishId: 'a', name: 'Dish a', deliveryDate: '2026-11-24' }; // Tuesday
    expect(chefsChoiceCategoryIdForOrderLine(line, 4, placements, DISHES)).toBe('cat_main');
    expect(chefsChoiceCategoryIdForOrderLine({ ...line, deliveryDate: '2026-11-23' }, 3, placements, DISHES)).toBe('cat_curry');
  });

  it('falls back to any placement of the dish when the day no longer has it', () => {
    expect(chefsChoiceCategoryIdForOrderLine({ cycleDishId: 'b', name: 'Dish b', deliveryDate: '2026-11-27' }, 1, placements, DISHES)).toBe('cat_main');
  });

  it('matches older lines without a dish id by name', () => {
    expect(chefsChoiceCategoryIdForOrderLine({ name: ' dish B ', deliveryDate: '2026-11-23' }, 3, placements, DISHES)).toBe('cat_main');
  });

  it('gives undefined for dishes that are not placed or not known', () => {
    expect(chefsChoiceCategoryIdForOrderLine({ cycleDishId: 'e', name: 'Dish e' }, null, placements, DISHES)).toBeUndefined();
    expect(chefsChoiceCategoryIdForOrderLine({ name: 'Curry of the Day' }, null, placements, DISHES)).toBeUndefined();
  });
});
