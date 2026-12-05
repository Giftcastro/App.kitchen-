import { CartItem, MenuCategory, MenuItem } from '../../types';
import { resolveReorder, resolveReorderLine } from '../reorder';

const item = (id: string, extra: Partial<MenuItem> = {}): MenuItem => ({
  id,
  categoryId: 'cat_wraps',
  name: `Dish ${id}`,
  description: '',
  ingredients: '',
  dietaryTags: [],
  price: 85,
  prices: { standard: 85 },
  addOns: [{ name: 'Coleslaw', price: 25 }],
  menuType: 'standard',
  isAvailable: true,
  ...extra,
});

const MENU = [
  item('wrap-salmon', { name: 'Salmon' }),
  item('poke-salmon', { name: 'Salmon', categoryId: 'cat_poke', prices: { standard: 150, large: 300 }, price: 150 }),
  item('sold-out', { isAvailable: false }),
  item('hidden-cat', { categoryId: 'cat_hidden' }),
];
const CATEGORIES: MenuCategory[] = [
  { id: 'cat_wraps', name: 'WRAPS', slug: 'wraps', menuType: 'standard', heroImage: '', displayOrder: 1, isActive: true },
  { id: 'cat_hidden', name: 'OLD', slug: 'old', menuType: 'standard', heroImage: '', displayOrder: 2, isActive: false },
];

// An order line as it comes back from order history: a snapshot, priced as it was then.
const line = (menuItemId: string, extra: Partial<CartItem> = {}, menu: Partial<MenuItem> = {}): CartItem => ({
  id: `line-${menuItemId}`,
  menuItem: item(menuItemId, { price: 60, prices: { standard: 60 }, name: 'Old name', ...menu }),
  quantity: 2,
  size: 'standard',
  targetDeliveryDate: '2026-11-03',
  unitPrice: 60,
  totalPrice: 120,
  ...extra,
});

describe('reorder', () => {
  it("uses today's dish and price, matched by id only", () => {
    const r = resolveReorderLine(line('poke-salmon'), MENU, CATEGORIES);
    expect(r.ok && r.menuItem.id).toBe('poke-salmon');
    expect(r.ok && r.menuItem.price).toBe(150);
  });

  it('never matches by name, so a renamed or same-named dish is not picked up', () => {
    // An old line whose dish was deleted: same name as a live dish, different id.
    const r = resolveReorderLine(line('deleted-id', {}, { name: 'Salmon' }), MENU, CATEGORIES);
    expect(r).toMatchObject({ ok: false, reason: 'not_on_menu' });
  });

  it('blocks sold-out dishes, hidden categories and Chef\'s Choice', () => {
    expect(resolveReorderLine(line('sold-out'), MENU, CATEGORIES)).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(resolveReorderLine(line('hidden-cat'), MENU, CATEGORIES)).toMatchObject({ ok: false, reason: 'category_hidden' });
    expect(resolveReorderLine(line('cyc_123', {}, { menuType: 'chefs_choice' }), MENU, CATEGORIES)).toMatchObject({
      ok: false,
      reason: 'chefs_choice',
    });
    expect(resolveReorderLine(line('chef_2_Monday_main'), MENU, CATEGORIES)).toMatchObject({ ok: false, reason: 'chefs_choice' });
  });

  it('blocks a large portion that is no longer offered', () => {
    expect(resolveReorderLine(line('wrap-salmon', { size: 'large' }), MENU, CATEGORIES)).toMatchObject({
      ok: false,
      reason: 'size_unavailable',
    });
    expect(resolveReorderLine(line('poke-salmon', { size: 'large' }), MENU, CATEGORIES).ok).toBe(true);
  });

  it("keeps add-ons still offered at today's price and reports the rest", () => {
    const r = resolveReorderLine(
      line('wrap-salmon', { selectedAddOns: [{ name: 'Coleslaw', price: 10 }, { name: 'Gone', price: 5 }] }),
      MENU,
      CATEGORIES
    );
    expect(r.ok && r.addOns).toEqual([{ name: 'Coleslaw', price: 25 }]);
    expect(r.ok && r.droppedAddOns).toEqual(['Gone']);
  });

  it('blocks everything until the menu has loaded', () => {
    expect(resolveReorder([line('wrap-salmon')], [], CATEGORIES)[0]).toMatchObject({ ok: false, reason: 'not_on_menu' });
  });
});

describe('reorder with choices (v24)', () => {
  const catalog = {
    groups: [
      {
        id: 'g-bread', name: 'Bread', minChoices: 1, maxChoices: 1, isActive: true,
        choices: [
          { id: 'c-white', groupId: 'g-bread', name: 'White', priceDelta: 0, isAvailable: true, displayOrder: 1 },
          { id: 'c-gf', groupId: 'g-bread', name: 'Gluten-free', priceDelta: 14, isAvailable: true, displayOrder: 2 },
        ],
      },
    ],
    links: [{ id: 'l1', menuItemId: 'wrap-salmon', groupId: 'g-bread', displayOrder: 1 }],
  };
  const withBread = (choiceId: string, price = 12) =>
    line('wrap-salmon', { selectedOptions: [{ groupId: 'g-bread', group: 'Bread', choiceId, choice: 'Old name', price }] });

  it("keeps the same choice, with today's name and price", () => {
    const r = resolveReorderLine(withBread('c-gf'), MENU, CATEGORIES, catalog);
    expect(r.ok && r.options).toEqual([{ groupId: 'g-bread', group: 'Bread', choiceId: 'c-gf', choice: 'Gluten-free', price: 14 }]);
  });

  it('blocks a meal that now needs a choice it never had', () => {
    const r = resolveReorderLine(line('wrap-salmon'), MENU, CATEGORIES, catalog);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe('choices_changed');
  });

  it('blocks a meal whose choice was removed or sold out', () => {
    expect(resolveReorderLine(withBread('c-gone'), MENU, CATEGORIES, catalog).ok).toBe(false);
    const soldOut = { ...catalog, groups: [{ ...catalog.groups[0], choices: catalog.groups[0].choices.map((c) => ({ ...c, isAvailable: c.id !== 'c-gf' })) }] };
    expect(resolveReorderLine(withBread('c-gf'), MENU, CATEGORIES, soldOut).ok).toBe(false);
  });

  it('drops choices for a dish that no longer asks for any', () => {
    const r = resolveReorderLine(withBread('c-gf'), MENU, CATEGORIES, { groups: [], links: [] });
    expect(r.ok && r.options).toEqual([]);
  });
});
