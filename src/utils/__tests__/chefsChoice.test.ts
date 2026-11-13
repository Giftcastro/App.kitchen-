import { CycleWeekPlan, MenuCategory } from '../../types';
import { buildChefsChoiceDishes, chefsChoiceCategories, weekdayOf } from '../chefsChoice';

const plans: CycleWeekPlan[] = [
  {
    week: 3,
    days: [
      {
        day: 'Tuesday',
        main_meal: 'Beef Lasagne',
        vegetarian_meal: 'Veg Lasagne',
        healthy_meal: 'Chicken Salad',
        curry_of_the_day: 'Butter Chicken',
        gourmet_sandwich: ' ',
      },
    ],
  },
];

describe('chefsChoice', () => {
  it('maps dates to weekdays, with none at weekends', () => {
    expect(weekdayOf('2026-11-17')).toBe('Tuesday');
    expect(weekdayOf('2026-11-21')).toBeNull();
  });

  it('builds one dish per planned slot, each in its own category, with checkout-compatible ids', () => {
    const dishes = buildChefsChoiceDishes(3, '2026-11-17', plans);
    expect(dishes.map((d) => d.categoryId)).toEqual([
      'cat_chefs_main',
      'cat_chefs_veg',
      'cat_chefs_healthy',
      'cat_chefs_curry',
    ]);
    expect(dishes[0].id).toBe('chef_3_Tuesday_main');
    expect(dishes[3]).toMatchObject({ id: 'chef_3_Tuesday_curry', description: 'Butter Chicken', price: 80 });
  });

  it('returns nothing for weekends or unplanned days', () => {
    expect(buildChefsChoiceDishes(3, '2026-11-21', plans)).toEqual([]);
    expect(buildChefsChoiceDishes(4, '2026-11-17', plans)).toEqual([]);
  });

  it('prefers saved categories, hides deactivated ones and falls back to defaults', () => {
    const saved: MenuCategory[] = [
      { id: 'cat_chefs_curry', name: 'CURRY CORNER', slug: 'c', menuType: 'chefs_choice', heroImage: '', displayOrder: 4 },
      { id: 'cat_chefs_veg', name: 'VEG', slug: 'v', menuType: 'chefs_choice', heroImage: 'x', displayOrder: 2, isActive: false },
    ];
    const cats = chefsChoiceCategories(saved);
    expect(cats.map((c) => c.id)).toEqual(['cat_chefs_main', 'cat_chefs_healthy', 'cat_chefs_curry', 'cat_chefs_sandwich']);
    const curry = cats.find((c) => c.id === 'cat_chefs_curry')!;
    expect(curry.name).toBe('CURRY CORNER');
    expect(curry.heroImage).toMatch(/^https:/);
  });
});
