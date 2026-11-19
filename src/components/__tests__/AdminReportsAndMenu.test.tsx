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
    addMenuItem: jest.fn(),
    updateMenuItem: jest.fn(),
    archiveMenuItem: jest.fn(),
    addCategory: jest.fn(),
    updateCategory: (...args: unknown[]) => mockUpdateCategory(...args),
  }),
}));


// Chef's Choice cycle: five weeks. Customers can see weeks 1-3 (locked); 4 and 5 are editable.
const mockUpdateDish = jest.fn().mockResolvedValue(undefined);
const mockRemoveWeek = jest.fn().mockResolvedValue('2026-12-07');
const mockPlaceDish = jest.fn().mockResolvedValue(undefined);
const mockWeeks = [1, 2, 3, 4, 5].map((id) => ({ id, position: id, title: 'Theme ' + id, description: '', isActive: true }));
const mockDishes = [
  { id: 'd1', name: 'Butter Chicken', description: '', ingredients: '', dietaryTags: ['Halaal'], priceRegular: 80, isAvailable: true, isDeleted: false },
  { id: 'd2', name: 'Veg Lasagne', description: '', ingredients: '', dietaryTags: [], priceRegular: 75, isAvailable: true, isDeleted: false },
];
const mockPlacements = [
  { id: 'p1', weekId: 1, dayName: 'Monday', categoryId: 'cat_chefs_main', dishId: 'd1', displayOrder: 1 },
  { id: 'p2', weekId: 4, dayName: 'Monday', categoryId: 'cat_chefs_main', dishId: 'd1', displayOrder: 1 },
];
const mockWeekFor: Record<string, number> = { '2026-11-16': 1, '2026-11-23': 2, '2026-11-30': 3, '2026-12-07': 4 };
jest.mock('../../context/CycleMenuContext', () => ({
  useCycleMenu: () => ({
    isLoaded: true,
    weeks: mockWeeks,
    activeWeeks: mockWeeks,
    schedule: [],
    dishes: mockDishes,
    placements: mockPlacements,
    dietaryTags: [],
    activeDietaryTagNames: ['Halaal', 'Vegetarian'],
    getWeekIdForDate: (d: string) => {
      const [y, m, day] = d.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, day));
      dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
      return mockWeekFor[dt.toISOString().slice(0, 10)] ?? 5;
    },
    labelForWeek: (id: number | null) => (id == null ? 'No week' : 'Week ' + id),
    lockedWeeks: new Set([1, 2, 3]),
    firstEditableMonday: '2026-12-07',
    chefsDishesForDate: () => [],
    refresh: jest.fn(),
    setNextWeek: jest.fn(),
    addWeek: jest.fn(),
    removeWeek: (...a: unknown[]) => mockRemoveWeek(...a),
    moveWeek: jest.fn(),
    updateWeekDetails: jest.fn(),
    addDish: jest.fn(),
    updateDish: (...a: unknown[]) => mockUpdateDish(...a),
    deleteDish: jest.fn(),
    placeDish: (...a: unknown[]) => mockPlaceDish(...a),
    removePlacement: jest.fn(),
    addDietaryTag: jest.fn(),
    updateDietaryTag: jest.fn(),
    deleteDietaryTag: jest.fn(),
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
  mockUpdateDish.mockClear();
  mockRemoveWeek.mockClear();
  mockPlaceDish.mockClear();
  mockShareXlsx.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Dish options (v24): none in these tests.
jest.mock('../../context/MenuOptionsContext', () => ({
  useMenuOptions: () => ({ groupsFor: () => [], catalog: { groups: [], links: [] }, isAvailable: true, isLoaded: true, setDishGroups: jest.fn() }),
}));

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
      isActive: true,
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

describe("Chef's Choice Cycle", () => {
  let tree: renderer.ReactTestRenderer;
  const openCycle = async () => {
    await act(async () => {
      tree = renderer.create(<AdminMenuTab />);
    });
    await act(async () => pressText(tree.root, "Chef's Choice Cycle"));
  };

  it('shows the order, which weeks customers can see, and when changes apply', async () => {
    await openCycle();
    const text = allText(tree.root);
    expect(text).toContain('Week 1 · Theme 1');
    expect(text).toContain('Week 5 · Theme 5');
    expect(text.match(/Showing to customers/g)).toHaveLength(3);
    expect(text).toContain('Mon 7 Dec');
  });

  it('will not remove a week customers can see', async () => {
    await openCycle();
    expect(byLabel(tree.root, 'Remove Theme 2').props.disabled).toBe(true);
    await act(async () => byLabel(tree.root, 'Remove Theme 2').props.onPress());
    expect(mockRemoveWeek).not.toHaveBeenCalled();
  });

  it('removes an unseen week only after confirming', async () => {
    await openCycle();
    await act(async () => byLabel(tree.root, 'Remove Theme 5').props.onPress());
    expect(mockRemoveWeek).not.toHaveBeenCalled();
    const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)[2];
    await act(async () => buttons.find((b: { text: string }) => b.text === 'Remove Week').onPress());
    expect(mockRemoveWeek).toHaveBeenCalledWith(5);
  });

  it('locks adding dishes to a visible week but still allows editing a dish', async () => {
    await openCycle();
    expect(allText(tree.root)).toContain('Customers can already see this week');
    expect(byLabel(tree.root, 'Add a dish to MAIN MEAL OF THE DAY on Monday').props.disabled).toBe(true);
    expect(byLabel(tree.root, 'Edit Butter Chicken').props.disabled).toBeFalsy();
  });

  it('checks prices before saving a dish, then saves them as numbers', async () => {
    await openCycle();
    await act(async () => byLabel(tree.root, 'Edit Butter Chicken').props.onPress());
    expect(allText(tree.root)).toContain('This dish is on 2 days');
    const inputs = tree.root.findAllByType(TextInput);
    const priceInput = inputs.find((i) => i.props.placeholder === '85.00')!;
    await act(async () => priceInput.props.onChangeText('abc'));
    await act(async () => pressText(tree.root, 'Save Dish'));
    expect(mockUpdateDish).not.toHaveBeenCalled();
    expect((Alert.alert as jest.Mock).mock.calls.at(-1)[0]).toBe('Invalid Price');

    await act(async () => priceInput.props.onChangeText('92.50'));
    await act(async () => tree.root.findAllByType(TextInput).find((i) => i.props.placeholder === 'None')!.props.onChangeText('110'));
    await act(async () => pressText(tree.root, 'Save Dish'));
    expect(mockUpdateDish).toHaveBeenCalledWith('d1', expect.objectContaining({ priceRegular: 92.5, priceLarge: 110, dietaryTags: ['Halaal'] }));
  });

  it('adds a library dish to a day of an editable week', async () => {
    await openCycle();
    await act(async () => pressText(tree.root, 'Week 4 · Theme 4'));
    await act(async () => byLabel(tree.root, 'Add a dish to VEGETARIAN MEAL OF THE DAY on Monday').props.onPress());
    await act(async () => pressText(tree.root, 'Veg Lasagne'));
    expect(mockPlaceDish).toHaveBeenCalledWith(4, 'Monday', 'cat_chefs_veg', 'd2');
  });
});
