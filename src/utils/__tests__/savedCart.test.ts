import { CartItem, MenuItem } from '../../types';
import { cartStorageKey, cartUnsyncedKey, chooseCartSource, restoreSavedCart, serializeCart } from '../savedCart';

const OPEN = ['2026-11-18', '2026-11-19'];

const BOWL: MenuItem = {
  id: 'meal-1',
  categoryId: 'cat-1',
  name: 'Chicken Bowl',
  description: '',
  ingredients: '',
  dietaryTags: [],
  price: 60,
  prices: { standard: 60, large: 75 },
  addOns: [{ name: 'Extra Bacon', price: 18 }],
  menuType: 'standard',
  isAvailable: true,
};

const line = (overrides: Partial<CartItem> = {}): CartItem => ({
  id: 'cart_1',
  menuItem: { ...BOWL, price: 50, prices: { standard: 50, large: 65 } },
  quantity: 2,
  size: 'standard',
  targetDeliveryDate: '2026-11-18',
  unitPrice: 50,
  totalPrice: 100,
  ...overrides,
});

const restore = (items: unknown, menuItems: MenuItem[] = [BOWL]) =>
  restoreSavedCart(JSON.stringify(items), { openDates: OPEN, menuItems });

describe('saved cart', () => {
  it('keeps each person\'s cart under their own key', () => {
    expect(cartStorageKey('user-a')).not.toBe(cartStorageKey('user-b'));
  });

  it('brings a cart back as it was saved', () => {
    const saved = [line({ allergyNotes: 'No nuts' })];
    const restored = restoreSavedCart(serializeCart(saved), { openDates: OPEN, menuItems: [] });
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ id: 'cart_1', quantity: 2, allergyNotes: 'No nuts', totalPrice: 100 });
  });

  it('drops meals for a day whose ordering has closed', () => {
    const restored = restore([line(), line({ id: 'cart_2', targetDeliveryDate: '2026-11-10' })]);
    expect(restored.map((l) => l.id)).toEqual(['cart_1']);
  });

  it('reprices from the current menu, so an old price is never shown', () => {
    const [restored] = restore([line()]);
    expect(restored.unitPrice).toBe(60);
    expect(restored.totalPrice).toBe(120);
  });

  it('reprices large portions and add-ons, and drops an add-on that was removed', () => {
    const [restored] = restore([
      line({ size: 'large', selectedAddOns: [{ name: 'Extra Bacon', price: 5 }, { name: 'Gone', price: 9 }] }),
    ]);
    expect(restored.selectedAddOns).toEqual([{ name: 'Extra Bacon', price: 18 }]);
    expect(restored.unitPrice).toBe(75 + 18);
  });

  it('drops a dish that was removed from the menu or marked sold out', () => {
    expect(restore([line()], [{ ...BOWL, isAvailable: false }])).toHaveLength(0);
    expect(restore([line()], [{ ...BOWL, id: 'another' }])).toHaveLength(0);
  });

  it('keeps Chef\'s Choice meals, which are not rows in the menu', () => {
    const chefs = line({ menuItem: { ...BOWL, id: 'cyc_5f0c', menuType: 'chefs_choice' } });
    expect(restore([chefs])).toHaveLength(1);
  });

  it('drops Chef\'s Choice meals saved from the old menu, which checkout would refuse', () => {
    const old = line({ menuItem: { ...BOWL, id: 'chef_2_Monday_main', menuType: 'chefs_choice' } });
    expect(restore([old])).toHaveLength(0);
  });

  it('keeps dishes when the menu is not known yet', () => {
    expect(restore([line()], [])).toHaveLength(1);
  });

  it('ignores damaged or tampered data instead of failing', () => {
    expect(restoreSavedCart('not json', { openDates: OPEN })).toEqual([]);
    expect(restoreSavedCart('{"a":1}', { openDates: OPEN })).toEqual([]);
    expect(restoreSavedCart(null, { openDates: OPEN })).toEqual([]);
    expect(restore([null, 5, { id: 'x' }, line({ quantity: 0 }), line({ quantity: -3 })])).toEqual([]);
  });

  it('caps a quantity at the most a customer can order', () => {
    expect(restore([line({ quantity: 5000 })])[0].quantity).toBe(20);
  });
});

describe('chooseCartSource: the cart follows the person between devices', () => {
  const device = '[{"id":"device-line"}]';

  it('uses the server copy when there is one: it holds every change made on any device', () => {
    expect(chooseCartSource(device, false, { status: 'found', items: [{ id: 'server-line' }] })).toEqual({
      raw: '[{"id":"server-line"}]',
      pushToServer: false,
    });
  });

  it('an empty server copy wins: the order was placed on another device', () => {
    expect(chooseCartSource(device, false, { status: 'found', items: [] })).toEqual({ raw: '[]', pushToServer: false });
  });

  it('uses this device when its last change never reached the server, and sends it', () => {
    expect(chooseCartSource(device, true, { status: 'found', items: [{ id: 'older' }] })).toEqual({
      raw: device,
      pushToServer: true,
    });
  });

  it('first time: no server copy yet, so the cart this device kept is moved to the server', () => {
    expect(chooseCartSource(device, false, { status: 'none' })).toEqual({ raw: device, pushToServer: true });
    expect(chooseCartSource(null, false, { status: 'none' })).toEqual({ raw: null, pushToServer: false });
  });

  it('offline or signed out of the server: this device only, nothing sent', () => {
    expect(chooseCartSource(device, true, { status: 'unavailable' })).toEqual({ raw: device, pushToServer: false });
  });

  it('a damaged server copy restores nothing rather than throwing', () => {
    expect(chooseCartSource(device, false, { status: 'found', items: { not: 'a list' } })).toEqual({
      raw: null,
      pushToServer: false,
    });
  });

  it('keeps one unsynced marker per person', () => {
    expect(cartUnsyncedKey('a')).not.toBe(cartUnsyncedKey('b'));
    expect(cartUnsyncedKey('a')).not.toBe(cartStorageKey('a'));
  });
});
