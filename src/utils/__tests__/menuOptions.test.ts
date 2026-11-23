import {
  canBeOrderedWithOptions,
  cartLineOptionProblem,
  checkChoices,
  describeOptions,
  groupRuleText,
  groupsForDish,
  optionsKey,
  optionsPrice,
  selectedOptionsFor,
  OptionsCatalog,
} from '../menuOptions';
import { CartItem, MenuItem, OptionGroup } from '../../types';

// The same dish and rules as supabase/audit/v21_local/30_v24_tests.sql.
const bread: OptionGroup = {
  id: 'g-bread', name: 'Bread', minChoices: 1, maxChoices: 1, isActive: true,
  choices: [
    { id: 'c-gf', groupId: 'g-bread', name: 'Gluten-free', priceDelta: 12, isAvailable: true, displayOrder: 3 },
    { id: 'c-white', groupId: 'g-bread', name: 'White', priceDelta: 0, isAvailable: true, displayOrder: 1 },
    { id: 'c-brown', groupId: 'g-bread', name: 'Brown', priceDelta: 0, isAvailable: true, displayOrder: 2 },
  ],
};
const extras: OptionGroup = {
  id: 'g-extras', name: 'Extras', minChoices: 0, maxChoices: 2, isActive: true,
  choices: [
    { id: 'c-cheese', groupId: 'g-extras', name: 'Cheese', priceDelta: 10, isAvailable: true, displayOrder: 1 },
    { id: 'c-avo', groupId: 'g-extras', name: 'Avo', priceDelta: 15, isAvailable: true, displayOrder: 2 },
    { id: 'c-egg', groupId: 'g-extras', name: 'Egg', priceDelta: 8, isAvailable: true, displayOrder: 3 },
  ],
};
const catalog: OptionsCatalog = {
  groups: [extras, bread, { ...bread, id: 'g-off', name: 'Off', isActive: false, choices: [] }],
  links: [
    { id: 'l2', menuItemId: 'sandwich1', groupId: 'g-extras', displayOrder: 2 },
    { id: 'l1', menuItemId: 'sandwich1', groupId: 'g-bread', displayOrder: 1 },
    { id: 'l3', menuItemId: 'sandwich1', groupId: 'g-off', displayOrder: 3 },
    { id: 'l4', cycleDishId: 'dish-9', groupId: 'g-bread', displayOrder: 1 },
  ],
};
const sandwich = { id: 'sandwich1', menuType: 'standard' as const };

describe('groupsForDish', () => {
  it('gives the active groups in the dish order, choices in their order', () => {
    const groups = groupsForDish(sandwich, catalog);
    expect(groups.map((g) => g.name)).toEqual(['Bread', 'Extras']);
    expect(groups[0].choices.map((c) => c.name)).toEqual(['White', 'Brown', 'Gluten-free']);
  });

  it("finds a Chef's Choice dish by its cycle dish, not the placement id", () => {
    expect(groupsForDish({ id: 'cyc_abc', cycleDishId: 'dish-9', menuType: 'chefs_choice' }, catalog).map((g) => g.id)).toEqual(['g-bread']);
    expect(groupsForDish({ id: 'dish-9', menuType: 'chefs_choice' }, catalog)).toEqual([]);
  });

  it('gives nothing for a dish without options', () => {
    expect(groupsForDish({ id: 'salad1', menuType: 'standard' }, catalog)).toEqual([]);
  });
});

describe('checkChoices', () => {
  const groups = groupsForDish(sandwich, catalog);

  it('requires the bread', () => {
    const r = checkChoices(groups, [], 'Club Sandwich');
    expect(r.ok).toBe(false);
    expect(r.byGroup['g-bread']).toBe('Choose your bread.');
    expect(r.byGroup['g-extras']).toBeUndefined();
  });

  it('accepts one bread and up to two extras', () => {
    expect(checkChoices(groups, ['c-brown']).ok).toBe(true);
    expect(checkChoices(groups, ['c-brown', 'c-cheese', 'c-avo']).ok).toBe(true);
  });

  it('refuses two breads, three extras, a repeat and a choice from elsewhere', () => {
    expect(checkChoices(groups, ['c-brown', 'c-white']).byGroup['g-bread']).toBe('Choose no more than 1.');
    expect(checkChoices(groups, ['c-brown', 'c-cheese', 'c-avo', 'c-egg']).byGroup['g-extras']).toBe('Choose no more than 2.');
    expect(checkChoices(groups, ['c-brown', 'c-brown']).ok).toBe(false);
    expect(checkChoices(groups, ['c-brown', 'somewhere-else']).ok).toBe(false);
  });

  it('refuses a sold-out choice, and says when a required group has nothing left', () => {
    const soldOut = groups.map((g) => (g.id === 'g-bread' ? { ...g, choices: g.choices.map((c) => ({ ...c, isAvailable: false })) } : g));
    expect(checkChoices(soldOut, ['c-brown']).ok).toBe(false);
    expect(checkChoices(soldOut, []).byGroup['g-bread']).toBe('No bread choices are available right now.');
    expect(canBeOrderedWithOptions(soldOut)).toBe(false);
    expect(canBeOrderedWithOptions(groups)).toBe(true);
  });
});

describe('selected options', () => {
  const groups = groupsForDish(sandwich, catalog);
  const chosen = selectedOptionsFor(groups, ['c-cheese', 'c-gf']);

  it('lists them in group order with prices from the menu', () => {
    expect(chosen).toEqual([
      { groupId: 'g-bread', group: 'Bread', choiceId: 'c-gf', choice: 'Gluten-free', price: 12 },
      { groupId: 'g-extras', group: 'Extras', choiceId: 'c-cheese', choice: 'Cheese', price: 10 },
    ]);
    expect(optionsPrice(chosen)).toBe(22);
  });

  it('describes them for carts and kitchen sheets', () => {
    expect(describeOptions(selectedOptionsFor(groups, ['c-brown', 'c-cheese', 'c-avo']))).toBe('Bread: Brown · Extras: Cheese, Avo');
    expect(describeOptions([])).toBe('');
  });

  it('keys a line by its choices, whatever order they were picked in', () => {
    expect(optionsKey(selectedOptionsFor(groups, ['c-cheese', 'c-gf']))).toBe(optionsKey(selectedOptionsFor(groups, ['c-gf', 'c-cheese'])));
    expect(optionsKey(selectedOptionsFor(groups, ['c-white']))).not.toBe(optionsKey(selectedOptionsFor(groups, ['c-brown'])));
  });

  it('describes group rules', () => {
    expect(groupRuleText(bread)).toBe('Required · choose 1');
    expect(groupRuleText(extras)).toBe('Optional · up to 2');
    expect(groupRuleText({ minChoices: 1, maxChoices: 3 })).toBe('Required · choose 1 to 3');
  });
});

describe('cartLineOptionProblem', () => {
  const groups = groupsForDish(sandwich, catalog);
  const line = (ids: string[], dish: Partial<MenuItem> = {}): CartItem => ({
    id: 'x',
    menuItem: { id: 'sandwich1', categoryId: 'c', name: 'Club Sandwich', description: '', ingredients: '', dietaryTags: [], price: 80, menuType: 'standard', isAvailable: true, ...dish },
    quantity: 1,
    selectedOptions: selectedOptionsFor(groups, ids),
    targetDeliveryDate: '2026-12-01',
    unitPrice: 80,
    totalPrice: 80,
  });

  it('is fine while the choices still match the menu', () => {
    expect(cartLineOptionProblem(line(['c-brown']), catalog)).toBeNull();
    expect(cartLineOptionProblem(line([], { id: 'salad1' }), catalog)).toBeNull();
  });

  it('flags a line added before the dish needed a choice', () => {
    expect(cartLineOptionProblem(line([]), catalog)).toBe('Bread: Choose your bread.');
  });

  it('flags a line whose choice price changed since it was added', () => {
    const repriced: OptionsCatalog = {
      ...catalog,
      groups: catalog.groups.map((g) => (g.id === 'g-extras' ? { ...g, choices: g.choices.map((c) => ({ ...c, priceDelta: c.priceDelta + 1 })) } : g)),
    };
    expect(cartLineOptionProblem(line(['c-brown', 'c-cheese']), repriced)).toMatch(/price of a choice has changed/);
  });
});
