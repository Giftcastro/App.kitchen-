import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CartProvider, useCart } from '../CartContext';
import { useDeliveryCalendar } from '../../hooks/useDeliveryCalendar';
import { MenuItem, CorporateAccount } from '../../types';
import { fetchSavedCartFromDb, saveCartToDb } from '../../services/supabaseDataService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// No live database in these tests: the cart works from what is cached on the device.
jest.mock('../../config/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: { channel: jest.fn(), removeChannel: jest.fn(), from: jest.fn() },
}));
jest.mock('../../services/supabaseDataService');

let mockUser: { id: string; role: string; companyId?: string; companyName?: string; email?: string } | null;
jest.mock('../AuthContext', () => ({
  useAuth: () => ({ currentUser: mockUser }),
}));

const COMPANY: CorporateAccount = {
  id: 'company-1',
  companyName: 'Test Co',
  domains: ['test.co'],
  activeUsersCount: 1,
  locations: ['Site One'],
  distanceKm: 5,
  discountType: 'fixed_zar',
  discountValue: 10,
  deliveryFeeMode: 'flat',
  flatFeeAmount: 20,
  createdAt: '2026-01-01',
};

const MEAL: MenuItem = {
  id: 'meal-1',
  categoryId: 'cat-1',
  name: 'Chicken Bowl',
  description: '',
  ingredients: '',
  dietaryTags: [],
  price: 50,
  menuType: 'standard',
  isAvailable: true,
};

let cart: ReturnType<typeof useCart>;
let calendar: ReturnType<typeof useDeliveryCalendar>;
const Capture = () => {
  cart = useCart();
  calendar = useDeliveryCalendar();
  return null;
};

const App = () => (
  <CartProvider>
    <Capture />
  </CartProvider>
);

const signInAs = async (tree: renderer.ReactTestRenderer, id: string | null) => {
  mockUser = id ? { id, role: 'user', companyId: 'company-1', companyName: 'Test Co' } : null;
  await act(async () => {
    tree.update(<App />);
  });
};

describe('cart totals and session scoping', () => {
  let tree: renderer.ReactTestRenderer;

  beforeEach(async () => {
    // Unless a test says otherwise, the server copy of the cart (v28) cannot be reached.
    (fetchSavedCartFromDb as jest.Mock).mockResolvedValue({ status: 'unavailable' });
    (saveCartToDb as jest.Mock).mockResolvedValue(false);
    await AsyncStorage.clear();
    await AsyncStorage.setItem('@kitchen_co_corporate_accounts_v3', JSON.stringify([COMPANY]));
    mockUser = { id: 'user-a', role: 'user', companyId: 'company-1', companyName: 'Test Co' };
    await act(async () => {
      tree = renderer.create(<App />);
    });
  });

  afterEach(() => {
    act(() => tree.unmount());
  });

  it('counts and prices every delivery day, each with its own fee and discount', () => {
    act(() => {
      cart.addItem(MEAL, 2, undefined, '2026-11-16');
      cart.addItem(MEAL, 1, undefined, '2026-11-17');
    });

    const totals = cart.getCartTotals();
    expect(totals.itemCount).toBe(3);
    expect(totals.deliveryDates).toEqual(['2026-11-16', '2026-11-17']);
    expect(totals.subtotalZar).toBe(150);
    expect(totals.discountZar).toBe(20); // R10 off each day's order
    expect(totals.deliveryFee).toBe(40); // R20 flat fee per delivery day
    expect(totals.totalZar).toBe(170);

    // Matches the per-day figures the server prices checkout with.
    const perDay = ['2026-11-16', '2026-11-17'].reduce((sum, d) => sum + cart.getActiveDateTotals(d).totalZar, 0);
    expect(totals.totalZar).toBe(perDay);
  });

  it('adds to the same line when the same meal is added again for the same day', () => {
    act(() => {
      cart.addItem(MEAL, 1, undefined, '2026-11-16');
      cart.addItem(MEAL, 2, undefined, '2026-11-16');
    });
    expect(cart.cartItems).toHaveLength(1);
    expect(cart.getCartTotals().itemCount).toBe(3);
  });

  it('reports an empty cart with no fee', () => {
    expect(cart.getCartTotals()).toMatchObject({ itemCount: 0, deliveryFee: 0, totalZar: 0, deliveryDates: [] });
  });

  it('keeps the cart when the same person stays signed in', async () => {
    act(() => cart.addItem(MEAL, 1, undefined, '2026-11-16'));
    await signInAs(tree, 'user-a');
    expect(cart.getCartTotals().itemCount).toBe(1);
  });

  it('empties the cart and forgets the chosen day on sign-out', async () => {
    act(() => cart.addItem(MEAL, 1, undefined, '2026-11-16'));
    const firstOpenDay = calendar.firstAvailableDate?.dateString;
    const otherDay = calendar.deliveryDates.find((d) => d.isAvailable && !d.isLocked && d.dateString !== firstOpenDay);
    act(() => calendar.setSelectedDate(otherDay!.dateString));
    expect(calendar.selectedDate).toBe(otherDay!.dateString);

    await signInAs(tree, null);
    expect(cart.cartItems).toHaveLength(0);
    expect(calendar.selectedDate).toBe(firstOpenDay);
  });

  it('does not hand one person\'s cart to the next person on the same device', async () => {
    act(() => cart.addItem(MEAL, 3, undefined, '2026-11-16'));
    await signInAs(tree, 'user-b');
    expect(cart.cartItems).toHaveLength(0);
    expect(cart.getCartTotals().itemCount).toBe(0);
  });
  describe('unpaid cart saved on the device', () => {
    const openDay = () => calendar.deliveryDates.find((d) => d.isAvailable && !d.isLocked)!.dateString;

    it('is there again after signing out and back in', async () => {
      const day = openDay();
      await act(async () => cart.addItem(MEAL, 2, 'No nuts', day));
      await signInAs(tree, null);
      expect(cart.cartItems).toHaveLength(0);

      await signInAs(tree, 'user-a');
      expect(cart.cartItems).toHaveLength(1);
      expect(cart.cartItems[0]).toMatchObject({ quantity: 2, allergyNotes: 'No nuts', targetDeliveryDate: day });
    });

    it('is there again after the app is closed and reopened', async () => {
      const day = openDay();
      await act(async () => cart.addItem(MEAL, 1, undefined, day));
      act(() => tree.unmount());
      await act(async () => {
        tree = renderer.create(<App />);
      });
      expect(cart.getCartTotals().itemCount).toBe(1);
    });

    it('still never reaches the next person, and returns to its owner afterwards', async () => {
      const day = openDay();
      await act(async () => cart.addItem(MEAL, 3, undefined, day));
      await signInAs(tree, 'user-b');
      expect(cart.cartItems).toHaveLength(0);
      await act(async () => cart.addItem(MEAL, 1, undefined, day));

      await signInAs(tree, 'user-a');
      expect(cart.getCartTotals().itemCount).toBe(3);
      await signInAs(tree, 'user-b');
      expect(cart.getCartTotals().itemCount).toBe(1);
    });

    it('stays empty once the cart is cleared or paid for', async () => {
      await act(async () => cart.addItem(MEAL, 1, undefined, openDay()));
      await act(async () => cart.clearAllCart());
      await signInAs(tree, null);
      await signInAs(tree, 'user-a');
      expect(cart.cartItems).toHaveLength(0);
    });

    it('does not bring back a meal for a day that has closed', async () => {
      await act(async () => cart.addItem(MEAL, 1, undefined, '2020-01-06'));
      await signInAs(tree, null);
      await signInAs(tree, 'user-a');
      expect(cart.cartItems).toHaveLength(0);
    });
  });

  describe('cart saved on the server, following the person between devices (v28)', () => {
    const openDay = () => calendar.deliveryDates.find((d) => d.isAvailable && !d.isLocked)!.dateString;
    const server = new Map<string, unknown[]>();
    // Changes reach the server shortly after the last one (800 ms).
    const waitForSync = () => act(() => new Promise((resolve) => setTimeout(resolve, 900)));
    /** A different phone or browser: nothing on the device except the company list. */
    const openOnAnotherDevice = async () => {
      act(() => tree.unmount());
      await AsyncStorage.clear();
      await AsyncStorage.setItem('@kitchen_co_corporate_accounts_v3', JSON.stringify([COMPANY]));
      await act(async () => {
        tree = renderer.create(<App />);
      });
    };

    beforeEach(() => {
      server.clear();
      (fetchSavedCartFromDb as jest.Mock).mockImplementation(async (id: string) =>
        server.has(id) ? { status: 'found', items: server.get(id) } : { status: 'none' }
      );
      (saveCartToDb as jest.Mock).mockImplementation(async (id: string, items: unknown[]) => {
        server.set(id, items);
        return true;
      });
    });

    it('is there on another device', async () => {
      const day = openDay();
      await act(async () => cart.addItem(MEAL, 2, 'No nuts', day));
      await waitForSync();
      expect(server.get('user-a')).toHaveLength(1);

      await openOnAnotherDevice();
      expect(cart.cartItems).toHaveLength(1);
      expect(cart.cartItems[0]).toMatchObject({ quantity: 2, allergyNotes: 'No nuts', targetDeliveryDate: day });
    });

    it('sends several quick changes once', async () => {
      const day = openDay();
      (saveCartToDb as jest.Mock).mockClear();
      await act(async () => {
        cart.addItem(MEAL, 1, undefined, day);
      });
      await act(async () => {
        cart.addItem(MEAL, 1, undefined, day);
      });
      await waitForSync();
      expect(saveCartToDb).toHaveBeenCalledTimes(1);
      expect((server.get('user-a') as { quantity: number }[])[0].quantity).toBe(2);
    });

    it('is empty here once the order was placed on another device', async () => {
      await act(async () => cart.addItem(MEAL, 1, undefined, openDay()));
      await waitForSync();
      server.set('user-a', []); // paid for on the other device
      await signInAs(tree, null);
      await signInAs(tree, 'user-a');
      expect(cart.cartItems).toHaveLength(0);
    });

    it('a change that never reached the server wins next time, and is sent then', async () => {
      server.set('user-a', []);
      (saveCartToDb as jest.Mock).mockResolvedValueOnce(false); // offline for the first save
      await act(async () => cart.addItem(MEAL, 1, undefined, openDay()));
      await waitForSync();
      expect(server.get('user-a')).toEqual([]);

      await signInAs(tree, null);
      await signInAs(tree, 'user-a');
      expect(cart.getCartTotals().itemCount).toBe(1);
      await waitForSync();
      expect(server.get('user-a')).toHaveLength(1);
    });

    it('first time after the update, the cart this device kept is moved to the server', async () => {
      act(() => tree.unmount());
      const day = openDay();
      const kept = [{ id: 'line-1', menuItem: MEAL, quantity: 1, size: 'standard', targetDeliveryDate: day, unitPrice: 50, totalPrice: 50 }];
      await AsyncStorage.setItem('@kitchen_co_cart_v1:user-a', JSON.stringify(kept));
      await act(async () => {
        tree = renderer.create(<App />);
      });
      expect(cart.getCartTotals().itemCount).toBe(1);
      await waitForSync();
      expect(server.get('user-a')).toHaveLength(1);
    });

    it("never shows one person's server cart to another", async () => {
      server.set('user-b', [{ id: 'x', menuItem: MEAL, quantity: 4, targetDeliveryDate: openDay() }]);
      (fetchSavedCartFromDb as jest.Mock).mockClear();
      await signInAs(tree, null);
      await signInAs(tree, 'user-a');
      expect(cart.cartItems).toHaveLength(0);
      expect((fetchSavedCartFromDb as jest.Mock).mock.calls).toEqual([['user-a']]);
    });
  });
});
