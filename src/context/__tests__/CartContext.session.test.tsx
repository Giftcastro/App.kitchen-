import React from 'react';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CartProvider, useCart } from '../CartContext';
import { useDeliveryCalendar } from '../../hooks/useDeliveryCalendar';
import { MenuItem, CorporateAccount } from '../../types';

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
});
