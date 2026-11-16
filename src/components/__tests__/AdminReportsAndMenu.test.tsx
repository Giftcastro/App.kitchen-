import React from 'react';
import renderer, { act, ReactTestInstance } from 'react-test-renderer';
import { Alert, ScrollView, Text, TextInput } from 'react-native';
import { AdminReportsTab } from '../admin/AdminReportsTab';
import { AdminMenuTab } from '../admin/AdminMenuTab';
import { RemoteImage } from '../RemoteImage';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));

jest.mock('../../theme/ThemeContext', () => {
  const { lightColors } = require('../../theme');
  return { useTheme: () => ({ theme: lightColors, isDark: false }) };
});

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'a1', role: 'admin' } }),
}));

const mockShareXlsx = jest.fn().mockResolvedValue(undefined);
jest.mock('../../services/export', () => ({
  ...jest.requireActual('../../services/export'),
  shareXlsx: (...args: unknown[]) => mockShareXlsx(...args),
}));

jest.mock('../../services/supabaseDataService', () => ({
  fetchComplaintsFromDb: jest.fn().mockResolvedValue([]),
  setComplaintStatusInDb: jest.fn(),
}));

// Monday 16 November 2026, 10:00 in South Africa.
const NOW = new Date('2026-11-16T08:00:00Z');

const mockCategories = [
  { id: 'cat_italy', name: 'Ciao Italy', slug: 'ciao-italy', menuType: 'standard', heroImage: 'https://img.example.com/italy.jpg', displayOrder: 1, isActive: true },
  { id: 'cat_bowl', name: 'Poke Bowl', slug: 'poke-bowl', menuType: 'standard', heroImage: 'https://img.example.com/bowl.jpg', displayOrder: 2, isActive: true },
];
const mockMenu = [
  { id: 'm1', name: 'Beef Lasagne', description: 'Oven baked', ingredients: '', dietaryTags: [], price: 80, categoryId: 'cat_italy', menuType: 'standard', isAvailable: true },
  { id: 'm2', name: 'Salmon Poke', description: 'Fresh', ingredients: '', dietaryTags: [], price: 90, categoryId: 'cat_bowl', menuType: 'standard', isAvailable: true },
  { id: 'm3', name: 'Tuna Poke', description: '', ingredients: '', dietaryTags: [], price: 95, categoryId: 'cat_bowl', menuType: 'standard', isAvailable: false },
];
const orderOf = (id: string, date: string, company: string, menuItemId: string, name: string, qty: number, total: number, status = 'delivered') => ({
  id,
  orderNumber: `ORD-${id}`,
  userId: `u-${company}`,
  companyName: company,
  targetDeliveryDate: date,
  deliveryDateFormatted: date,
  status,
  items: [{ id: `l-${id}`, menuItem: { id: menuItemId, name, categoryId: 'cat_standard', menuType: 'standard' }, quantity: qty, totalPrice: total, selectedAddOns: [] }],
  itemSubtotal: total,
  deliveryFee: 0,
  discountZar: 0,
  vatAmount: 0,
  totalPaid: total,
});
const mockOrders = [
  orderOf('1', '2026-11-03', 'Ecogra', 'm1', 'Beef Lasagne', 2, 160),
  orderOf('2', '2026-11-04', 'RCL', 'm2', 'Salmon Poke', 1, 90),
  orderOf('3', '2026-11-18', 'RCL', 'm2', 'Salmon Poke', 1, 97, 'paid_scheduled'),
];

const mockUpdateCategory = jest.fn().mockResolvedValue(undefined);
jest.mock('../../context/CartContext', () => ({
  useCart: () => ({
    orderHistory: mockOrders,
    corporateAccounts: [{ id: 'c1', companyName: 'Ecogra' }, { id: 'c2', companyName: 'RCL' }],
    menuItems: mockMenu,
    categories: mockCategories,
    cycleWeeks: [],
    cyclePlans: [],
    activeCycleWeekNumber: 1,
    getCycleWeekForDate: () => 1,
    setActiveCycleWeek: jest.fn(),
    addMenuItem: jest.fn(),
    updateMenuItem: jest.fn(),
    archiveMenuItem: jest.fn(),
    addCategory: jest.fn(),
    updateCategory: (...args: unknown[]) => mockUpdateCategory(...args),
    updateCycleDayPlan: jest.fn(),
    updateCycleRotation: jest.fn(),
  }),
}));

const textOf = (node: ReactTestInstance): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allText = (root: ReactTestInstance): string => root.findAllByType(Text).map(textOf).join(' | ');
const byLabel = (root: ReactTestInstance, label: string): ReactTestInstance =>
  root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const pressText = (root: ReactTestInstance, label: string) => {
  // The same words can appear in a list and on a button; press the one that is a button.
  for (const match of root.findAllByType(Text).filter((t) => textOf(t) === label)) {
    let node: ReactTestInstance | null = match;
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    if (node) return node.props.onPress();
  }
  throw new Error(`Nothing pressable labelled "${label}"`);
};

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(NOW);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockUpdateCategory.mockClear();
  mockShareXlsx.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Reports tab', () => {
  const render = async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<AdminReportsTab />);
    });
    return tree;
  };

  it('shows the three filters, the four blocks and both charts for this month', async () => {
    const text = allText((await render()).root);
    for (const label of ['This Month', 'All Companies', 'All Categories', 'Total Sales', 'Orders Completed', 'Avg. Order Value', 'Top Item', 'Revenue Over Time', 'Revenue Share by Item']) {
      expect(text).toContain(label);
    }
    expect(text).toContain('R 347.00'); // 160 + 90 + 97
    expect(text).toContain('Delivered, of 3 paid · 1 still to deliver');
    expect(text).toContain('R 115.67'); // 347 / 3
    expect(text).toContain('Salmon Poke');
    expect(text).toContain('Deliveries: 1 Nov to 30 Nov 2026');
  });

  it('recalculates every figure when a company is picked from the pop-up', async () => {
    const tree = await render();
    await act(async () => byLabel(tree.root, 'Filter: All Companies').props.onPress());
    expect(allText(tree.root)).toContain('Filter by Company');
    await act(async () => pressText(tree.root, 'Ecogra'));
    const text = allText(tree.root);
    expect(text).toContain('R 160.00');
    expect(text).not.toContain('R 347.00');
    expect(text).toContain('Clear filters');
  });

  it('recalculates when a menu category is picked', async () => {
    const tree = await render();
    await act(async () => byLabel(tree.root, 'Filter: All Categories').props.onPress());
    await act(async () => pressText(tree.root, 'Poke Bowl'));
    const text = allText(tree.root);
    expect(text).toContain('R 187.00'); // 90 + 97
    expect(text).toContain('R 93.50');
  });

  it('exports a workbook named after the filters', async () => {
    const tree = await render();
    await act(async () => byLabel(tree.root, 'Export this report to Excel').props.onPress());
    expect(mockShareXlsx).toHaveBeenCalledTimes(1);
    expect(mockShareXlsx.mock.calls[0][0]).toBe('YKC_Business_Report_This_Month_2026-11-16');
  });

  it('does not export an empty report', async () => {
    const tree = await render();
    await act(async () => byLabel(tree.root, 'Filter: This Month').props.onPress());
    await act(async () => pressText(tree.root, 'Today'));
    await act(async () => byLabel(tree.root, 'Export this report to Excel').props.onPress());
    expect(mockShareXlsx).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Nothing to Export', expect.any(String));
  });
});

describe('Menu Catalog', () => {
  const render = async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<AdminMenuTab />);
    });
    return tree;
  };
  const isInsideHorizontalScroller = (node: ReactTestInstance): boolean => {
    for (let n: ReactTestInstance | null = node; n; n = n.parent) {
      if (n.type === ScrollView && n.props.horizontal) return true;
    }
    return false;
  };

  it('shows one image per category and none on the dish rows', async () => {
    const tree = await render();
    const banners = tree.root.findAllByType(RemoteImage);
    expect(banners.map((b) => b.props.uri)).toEqual(['https://img.example.com/italy.jpg', 'https://img.example.com/bowl.jpg']);
    const text = allText(tree.root);
    expect(text).toContain('Beef Lasagne');
    expect(text).toContain('1 in stock · 1 sold out');
    expect(text).toContain('Edit Item');
    // Banners ask the host for a banner-sized picture; the dish rows have no picture at all.
    expect(banners.every((b) => b.props.size === 'banner')).toBe(true);
  });

  it('keeps All Categories fixed while the other categories scroll', async () => {
    const tree = await render();
    const pill = (label: string) => tree.root.findAllByType(Text).find((t) => textOf(t) === label)!;
    expect(isInsideHorizontalScroller(pill('All Categories'))).toBe(false);
    expect(isInsideHorizontalScroller(pill('Poke Bowl'))).toBe(true);
  });

  it('shows only the chosen category', async () => {
    const tree = await render();
    await act(async () => pressText(tree.root, 'Poke Bowl'));
    expect(tree.root.findAllByType(RemoteImage).map((b) => b.props.uri)).toEqual(['https://img.example.com/bowl.jpg']);
    expect(allText(tree.root)).not.toContain('Beef Lasagne');
  });

  const openImageEditor = async (tree: renderer.ReactTestRenderer) => {
    await act(async () => byLabel(tree.root, 'Change the image or name of Ciao Italy').props.onPress());
    return tree.root.findAllByType(TextInput).find((i) => i.props.placeholder === 'https://...')!;
  };

  it('saves a new category image link to the database', async () => {
    const tree = await render();
    const input = await openImageEditor(tree);
    expect(input.props.value).toBe('https://img.example.com/italy.jpg');
    await act(async () => input.props.onChangeText('https://img.example.com/new-italy.jpg'));
    await act(async () => pressText(tree.root, 'Save Category'));
    expect(mockUpdateCategory).toHaveBeenCalledWith('cat_italy', {
      name: 'Ciao Italy',
      heroImage: 'https://img.example.com/new-italy.jpg',
    });
  });

  it('refuses an unsafe link and saves nothing', async () => {
    const tree = await render();
    const input = await openImageEditor(tree);
    await act(async () => input.props.onChangeText('javascript:alert(1)'));
    expect(allText(tree.root)).toContain('The link must start with https://');
    await act(async () => pressText(tree.root, 'Save Category'));
    expect(mockUpdateCategory).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Image Link Not Accepted', expect.any(String));
  });

  it('refuses a link whose image did not load', async () => {
    const tree = await render();
    const input = await openImageEditor(tree);
    const url = 'https://img.example.com/missing.jpg';
    await act(async () => input.props.onChangeText(url));
    const preview = tree.root.findAllByType(RemoteImage).find((b) => b.props.uri === url)!;
    await act(async () => preview.props.onError());
    expect(allText(tree.root)).toContain('That link did not show an image.');
    await act(async () => pressText(tree.root, 'Save Category'));
    expect(mockUpdateCategory).not.toHaveBeenCalled();
  });
});
