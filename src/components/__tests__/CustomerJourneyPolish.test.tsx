import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AllergyModal } from '../AllergyModal';
import { BottomNavBar } from '../BottomNavBar';
import { PayFastModal } from '../PayFastModal';
import { darkColors, lightColors, pantryDarkColors, pantryLightColors } from '../../theme';
import { MENU_ITEMS } from '../../data/mockData';
import {
  clearLivePublicHolidays,
  getSouthAfricanHoliday,
  setLivePublicHolidays,
  subscribePublicHolidays,
} from '../../data/holidays';
import {
  EPHEMERAL_SESSION_KEY,
  clearEphemeralSessionMarker,
  markSessionPersistence,
  resetEphemeralRuntimeForTests,
  shouldClearEphemeralSessionOnStartup,
} from '../../utils/sessionPersistence';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 20, left: 0 }),
}));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(() => new Promise(() => {})),
  dismissAuthSession: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('../../theme/ThemeContext', () => {
  const { lightColors: light } = require('../../theme');
  return { useTheme: () => ({ theme: light, themeMode: 'light', isDark: false }) };
});
jest.mock('../../context/MenuOptionsContext', () => ({
  useMenuOptions: () => ({
    groupsFor: () => [],
    catalog: { groups: [], links: [] },
    isAvailable: true,
    isLoaded: true,
    setDishGroups: jest.fn(),
  }),
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'u1', companyName: 'Betway', deliveryFloor: '1st Floor Delivery' } }),
}));
jest.mock('../../services/errorReporting', () => ({ reportError: jest.fn() }));
jest.mock('../../services/supabaseDataService', () => ({
  createPayFastCheckout: jest.fn(),
  fetchPaymentIntentStatus: jest.fn(),
}));

const textOf = (node: renderer.ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

function contrastRatio(fgHex: string, bgHex: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    const rgb = [0, 2, 4]
      .map((i) => parseInt(clean.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = lum(fgHex);
  const l2 = lum(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('Theme WCAG AA contrast', () => {
  const palettes = [
    ['Ink Light', lightColors],
    ['Ink Dark', darkColors],
    ['Pantry Light', pantryLightColors],
    ['Pantry Dark', pantryDarkColors],
  ] as const;

  it.each(palettes)('%s meets 4.5:1 for primary, secondary, and muted text on background and surface', (_name, palette) => {
    for (const fg of [palette.textPrimary, palette.textSecondary, palette.textMuted]) {
      expect(contrastRatio(fg, palette.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(fg, palette.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Remember Me session persistence', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetEphemeralRuntimeForTests();
  });

  it('keeps persistent sessions when Remember me is checked', async () => {
    await markSessionPersistence(true);
    expect(await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY)).toBeNull();
    resetEphemeralRuntimeForTests();
    expect(await shouldClearEphemeralSessionOnStartup()).toBe(false);
  });

  it('clears ephemeral sessions on a fresh native launch after Remember me is unchecked', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await markSessionPersistence(false);
    expect(await AsyncStorage.getItem(EPHEMERAL_SESSION_KEY)).toBe('1');
    // Same runtime stays active
    expect(await shouldClearEphemeralSessionOnStartup()).toBe(false);
    // Cold restart resets runtime flag
    resetEphemeralRuntimeForTests();
    expect(await shouldClearEphemeralSessionOnStartup()).toBe(true);
    await clearEphemeralSessionMarker();
    expect(await shouldClearEphemeralSessionOnStartup()).toBe(false);
  });
});

describe('AllergyModal multi-day quantity allocation', () => {
  it('applies the quantity stepper to every selected delivery day and updates total and post-add text', () => {
    const mockDates = [
      {
        dateString: '2026-12-10',
        dayName: 'Thu',
        dayNumber: 10,
        monthName: 'Dec',
        year: 2026,
        fullFormattedDate: 'Thursday, 10 Dec 2026',
        isAvailable: true,
        isLocked: false,
        isHoliday: false,
        cutoffDeadlineFormatted: 'Tuesday, 8 Dec at 9:00 AM SAST',
        noticeBannerText: 'Notice',
      },
      {
        dateString: '2026-12-11',
        dayName: 'Fri',
        dayNumber: 11,
        monthName: 'Dec',
        year: 2026,
        fullFormattedDate: 'Friday, 11 Dec 2026',
        isAvailable: true,
        isLocked: false,
        isHoliday: false,
        cutoffDeadlineFormatted: 'Wednesday, 9 Dec at 9:00 AM SAST',
        noticeBannerText: 'Notice',
      },
    ];
    const standardDish = { ...MENU_ITEMS[0], menuType: 'standard' as const, price: 100, prices: { standard: 100 } };
    const onConfirm = jest.fn();

    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <AllergyModal
          visible
          dish={standardDish}
          selectedDateOption={mockDates[0]}
          availableDates={mockDates}
          onClose={jest.fn()}
          onConfirm={onConfirm}
        />
      );
    });

    // Select a second day
    act(() => {
      tree.root.findByProps({ testID: 'deliver-date-2026-12-11' }).props.onPress();
    });
    // Increment quantity from 1 to 3 per day (6 total portions)
    act(() => {
      tree.root.findByProps({ testID: 'qty-increment' }).props.onPress();
    });
    act(() => {
      tree.root.findByProps({ testID: 'qty-increment' }).props.onPress();
    });

    expect(textOf(tree.root.findByProps({ testID: 'quantity-sublabel' }))).toContain('6 portions across 2 days');
    expect(textOf(tree.root.findByProps({ testID: 'add-to-basket-button' }))).toContain('R 600.00');

    act(() => {
      tree.root.findByProps({ testID: 'add-to-basket-button' }).props.onPress();
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    const [, totalPortions, , , , dateAllocations] = onConfirm.mock.calls[0];
    expect(totalPortions).toBe(6);
    expect(dateAllocations).toEqual([
      { dateString: '2026-12-10', quantity: 3 },
      { dateString: '2026-12-11', quantity: 3 },
    ]);
    expect(textOf(tree.root.findByProps({ testID: 'post-add-subtitle' }))).toContain('6 portions (3 per day)');
    expect(textOf(tree.root.findByProps({ testID: 'post-add-subtitle' }))).toContain('2 delivery days');
  });
});

describe('BottomNavBar active dot and Reduce Transparency', () => {
  it('hides the Orders dot when there are no active orders and shows it when active orders exist', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(false);
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<BottomNavBar currentTab="home" onTabChange={jest.fn()} activeOrderCount={0} />);
    });
    expect(tree.root.findAllByProps({ testID: 'orders-active-dot' })).toHaveLength(0);

    await act(async () => {
      tree.update(<BottomNavBar currentTab="home" onTabChange={jest.fn()} activeOrderCount={2} />);
    });
    expect(tree.root.findAllByProps({ testID: 'orders-active-dot' }).length).toBeGreaterThan(0);
  });
});

describe('PayFastModal multi-day summary', () => {
  it('shows the multi-day count from checkoutPayload instead of a single unrelated calendar day', async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PayFastModal
          visible
          onClose={jest.fn()}
          totalZarFormatted="R 220.00"
          amountDue={220}
          itemCount={2}
          checkoutPayload={{
            floor: '1st Floor Delivery',
            dates: [
              { date: '2026-12-10', items: [{ menuItemId: 'm1', size: 'standard', quantity: 1, addOns: [] }] },
              { date: '2026-12-11', items: [{ menuItemId: 'm1', size: 'standard', quantity: 1, addOns: [] }] },
            ],
          }}
          onPaymentConfirmed={jest.fn()}
        />
      );
    });

    expect(textOf(tree.root.findByProps({ testID: 'payfast-delivery-summary' }))).toContain('2 delivery days');
  });
});

describe('Live public holidays integration', () => {
  afterEach(() => {
    clearLivePublicHolidays();
  });

  it('merges live database holidays on top of static SA holidays and notifies subscribers', () => {
    const listener = jest.fn();
    const unsub = subscribePublicHolidays(listener);
    expect(getSouthAfricanHoliday('2028-05-01')).toBeNull();

    setLivePublicHolidays([{ date: '2028-05-01', name: "Workers' Day 2028" }]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getSouthAfricanHoliday('2028-05-01')).toBe("Workers' Day 2028");
    unsub();
  });
});
