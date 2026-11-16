import { CartItem, MenuCategory, MenuItem, OrderHistoryItem, OrderStatus } from '../../types';
import {
  CHEFS_CHOICE_CATEGORY,
  OFF_MENU_CATEGORY,
  ReportComplaintInput,
  ReportFilters,
  attributeOrderRevenue,
  buildReport,
  createCategoryResolver,
  periodRange,
  previousPeriodRange,
  rangeLabel,
  sastDateOf,
} from '../reportAnalytics';

// Monday 16 November 2026.
const TODAY = '2026-11-16';

const CATEGORIES = [
  { id: 'cat_italy', name: 'Ciao Italy', menuType: 'standard', displayOrder: 1 },
  { id: 'cat_bowl', name: 'Poke Bowl', menuType: 'standard', displayOrder: 2 },
  { id: 'cat_chefs_main', name: "Chef's Main", menuType: 'chefs_choice', displayOrder: 3 },
] as unknown as MenuCategory[];

const MENU = [
  { id: 'm_lasagne', name: 'Beef Lasagne', categoryId: 'cat_italy', menuType: 'standard', isAvailable: true },
  { id: 'm_penne', name: 'Chicken Penne', categoryId: 'cat_italy', menuType: 'standard', isAvailable: true },
  { id: 'm_poke', name: 'Salmon Poke', categoryId: 'cat_bowl', menuType: 'standard', isAvailable: true },
  { id: 'm_tuna', name: 'Tuna Poke', categoryId: 'cat_bowl', menuType: 'standard', isAvailable: true },
  { id: 'm_old', name: 'Retired Wrap', categoryId: 'cat_bowl', menuType: 'standard', isAvailable: false },
] as unknown as MenuItem[];

const line = (menuItemId: string, name: string, quantity: number, totalPrice: number, extra: Partial<CartItem> = {}): CartItem =>
  ({
    id: `${menuItemId}-${Math.random()}`,
    // Exactly what the database mapper produces: no real category on the line.
    menuItem: { id: menuItemId, name, categoryId: 'cat_standard', menuType: 'standard' },
    quantity,
    totalPrice,
    unitPrice: totalPrice / quantity,
    size: 'standard',
    selectedAddOns: [],
    ...extra,
  }) as unknown as CartItem;

const chefsLine = (name: string, quantity: number, totalPrice: number): CartItem =>
  ({
    id: `chef-${name}`,
    menuItem: { id: `chef_${name}`, name, categoryId: 'cat_chefs_choice', menuType: 'chefs_choice' },
    quantity,
    totalPrice,
    selectedAddOns: [],
  }) as unknown as CartItem;

let seq = 0;
const order = (
  date: string,
  status: OrderStatus,
  company: string,
  items: CartItem[],
  totalPaid: number,
  extra: Partial<OrderHistoryItem> = {}
): OrderHistoryItem => {
  seq += 1;
  return {
    id: `o${seq}`,
    orderNumber: `ORD-${String(seq).padStart(3, '0')}`,
    userId: `u-${company}`,
    companyName: company,
    targetDeliveryDate: date,
    deliveryDateFormatted: date,
    status,
    items,
    totalPaid,
    itemSubtotal: items.reduce((s, i) => s + i.totalPrice, 0),
    deliveryFee: 0,
    discountZar: 0,
    vatAmount: 0,
    ...extra,
  } as unknown as OrderHistoryItem;
};

const resolveCategory = createCategoryResolver(MENU, CATEGORIES);
const ctx = { todayIso: TODAY, resolveCategory, knownCompanies: ['Ecogra', 'RCL'], menuItems: MENU, categories: CATEGORIES };
const filters = (overrides: Partial<ReportFilters> = {}): ReportFilters => ({
  period: 'this_month',
  company: null,
  categoryId: null,
  ...overrides,
});

// A small month of trading.
const A = order('2026-11-02', 'delivered', 'Ecogra', [line('m_lasagne', 'Beef Lasagne', 2, 160), line('m_poke', 'Salmon Poke', 1, 90)], 275, {
  deliveryFee: 25,
  rating: { rating: 5, submittedAt: '' },
});
const B = order('2026-11-03', 'delivered', 'RCL', [line('m_lasagne', 'Beef Lasagne', 1, 80)], 72, {
  discountZar: 8,
  rating: { rating: 2, feedback: 'Cold on arrival', submittedAt: '' },
});
const C = order('2026-11-17', 'paid_scheduled', 'Ecogra', [line('m_poke', 'Salmon Poke', 3, 270)], 270);
const D = order('2026-11-04', 'unfulfilled', 'RCL', [chefsLine('Curry of the Day: Butter Chicken', 1, 80)], 80);
const CANCELLED = order('2026-11-05', 'cancelled', 'Ecogra', [line('m_penne', 'Chicken Penne', 5, 400)], 400);
const UNPAID = order('2026-11-05', 'pending_payment', 'Ecogra', [line('m_penne', 'Chicken Penne', 5, 400)], 400);
const OCTOBER = order('2026-10-20', 'delivered', 'Ecogra', [line('m_penne', 'Chicken Penne', 2, 160)], 160);
const ORDERS = [A, B, C, D, CANCELLED, UNPAID, OCTOBER];

const complaint = (overrides: Partial<ReportComplaintInput>): ReportComplaintInput => ({
  id: `c-${Math.random()}`,
  ticketRef: 'TCK-1',
  customerName: 'Sam',
  companyName: 'RCL',
  orderId: null,
  category: 'quality_issue',
  body: 'Problem',
  status: 'open',
  createdAt: '2026-11-03T10:00:00Z',
  resolvedAt: null,
  ...overrides,
});

describe('report periods', () => {
  it('gives each period its first and last delivery date', () => {
    expect(periodRange('today', TODAY)).toEqual({ from: '2026-11-16', to: '2026-11-16' });
    expect(periodRange('this_week', '2026-11-19')).toEqual({ from: '2026-11-16', to: '2026-11-22' });
    expect(periodRange('this_month', TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodRange('last_month', TODAY)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(periodRange('last_30_days', TODAY)).toEqual({ from: '2026-10-18', to: '2026-11-16' });
    expect(periodRange('last_90_days', TODAY)).toEqual({ from: '2026-08-19', to: '2026-11-16' });
    expect(periodRange('year_to_date', TODAY)).toEqual({ from: '2026-01-01', to: '2026-11-16' });
    expect(periodRange('all_time', TODAY)).toEqual({ from: null, to: null });
  });

  it('crosses a year end for last month', () => {
    expect(periodRange('last_month', '2027-01-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('compares with a period of the same kind', () => {
    expect(previousPeriodRange('this_month', TODAY)?.range).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(previousPeriodRange('last_month', TODAY)?.range).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(previousPeriodRange('this_week', TODAY)?.range).toEqual({ from: '2026-11-09', to: '2026-11-15' });
    expect(previousPeriodRange('today', TODAY)?.range).toEqual({ from: '2026-11-09', to: '2026-11-09' });
    expect(previousPeriodRange('last_30_days', TODAY)?.range).toEqual({ from: '2026-09-18', to: '2026-10-17' });
    expect(previousPeriodRange('all_time', TODAY)).toBeNull();
    expect(previousPeriodRange('year_to_date', TODAY)).toBeNull();
  });

  it('labels ranges', () => {
    expect(rangeLabel({ from: '2026-11-01', to: '2026-11-30' })).toBe('1 Nov to 30 Nov 2026');
    expect(rangeLabel({ from: '2026-12-28', to: '2027-01-03' })).toBe('28 Dec 2026 to 3 Jan 2027');
    expect(rangeLabel({ from: TODAY, to: TODAY })).toBe('16 Nov 2026');
    expect(rangeLabel({ from: null, to: null })).toBe('All delivery dates');
  });

  it('dates a late-evening UTC timestamp to the next South African day', () => {
    expect(sastDateOf('2026-11-03T22:30:00Z')).toBe('2026-11-04');
    expect(sastDateOf('2026-11-03T10:00:00Z')).toBe('2026-11-03');
    expect(sastDateOf('not a date')).toBe('');
  });
});

describe('category lookup', () => {
  it('finds the real category through the menu item id', () => {
    expect(resolveCategory(line('m_poke', 'Salmon Poke', 1, 90))).toEqual({ id: 'cat_bowl', name: 'Poke Bowl' });
  });

  it("groups every Chef's Choice line together", () => {
    expect(resolveCategory(chefsLine('Curry of the Day', 1, 80))).toEqual(CHEFS_CHOICE_CATEGORY);
  });

  it('marks a dish deleted from the menu rather than guessing', () => {
    expect(resolveCategory(line('gone', 'Mystery Dish', 1, 80))).toEqual(OFF_MENU_CATEGORY);
  });
});

describe('sharing an order payment across its meals', () => {
  it('shares by menu price and adds back up to what was paid', () => {
    const shares = attributeOrderRevenue(A);
    expect(shares[0]).toBeCloseTo(176); // 275 x 160/250
    expect(shares[1]).toBeCloseTo(99);
    expect(shares[0] + shares[1]).toBeCloseTo(275);
  });

  it('shares by quantity when the lines carry no prices', () => {
    const o = order('2026-11-02', 'delivered', 'Ecogra', [line('m_poke', 'A', 1, 0), line('m_tuna', 'B', 3, 0)], 100);
    expect(attributeOrderRevenue(o)).toEqual([25, 75]);
  });
});

describe('business report', () => {
  const report = buildReport(ORDERS, [], filters(), ctx);

  it('counts paid orders delivered in the period, and nothing cancelled, unpaid or from another month', () => {
    expect(report.orders.map((o) => o.id)).toEqual([A.id, B.id, D.id, C.id]);
    expect(report.totals.orders).toBe(4);
    expect(report.totals.sales).toBeCloseTo(697); // 275 + 72 + 80 + 270
    expect(report.totals.meals).toBe(8);
    expect(report.totals.avgOrderValue).toBeCloseTo(174.25);
  });

  it('separates completed, still to deliver and reported not delivered', () => {
    expect(report.totals.delivered).toBe(2);
    expect(report.totals.active).toBe(1);
    expect(report.totals.unfulfilled).toBe(1);
    expect(report.totals.fulfilmentRate).toBeCloseTo(66.67, 1);
  });

  it('names the top item by meals sold', () => {
    expect(report.topItem?.name).toBe('Salmon Poke');
    expect(report.topItem?.meals).toBe(4);
  });

  it('makes dish, category and company sales each add up to total sales', () => {
    const sum = (rows: { revenue: number }[]) => rows.reduce((s, r) => s + r.revenue, 0);
    expect(sum(report.dishes)).toBeCloseTo(report.totals.sales);
    expect(sum(report.categories)).toBeCloseTo(report.totals.sales);
    expect(sum(report.companies)).toBeCloseTo(report.totals.sales);
    expect(sum(report.series.buckets)).toBeCloseTo(report.totals.sales);
    expect(sum(report.weekdays)).toBeCloseTo(report.totals.sales);
    expect(sum(report.revenueShare)).toBeCloseTo(report.totals.sales);
    expect(report.revenueShare.reduce((s, r) => s + r.pct, 0)).toBeCloseTo(100);
  });

  it('shows the top three earners and groups the rest as Others', () => {
    const many = [
      order('2026-11-02', 'delivered', 'Ecogra', [
        line('m_lasagne', 'Beef Lasagne', 1, 400),
        line('m_penne', 'Chicken Penne', 1, 300),
        line('m_poke', 'Salmon Poke', 1, 200),
        line('m_tuna', 'Tuna Poke', 1, 60),
        chefsLine('Curry', 1, 40),
      ], 1000),
    ];
    const share = buildReport(many, [], filters(), ctx).revenueShare;
    expect(share.map((s) => s.label)).toEqual(['Beef Lasagne', 'Chicken Penne', 'Salmon Poke', 'Others']);
    expect(share.map((s) => Math.round(s.pct))).toEqual([40, 30, 20, 10]);
    expect(share[3].isOther).toBe(true);
  });

  it('has no Others slice when three or fewer dishes sold', () => {
    expect(report.revenueShare.some((s) => s.isOther)).toBe(false);
  });

  it('filters by company', () => {
    const rcl = buildReport(ORDERS, [], filters({ company: 'RCL' }), ctx);
    expect(rcl.totals.orders).toBe(2);
    expect(rcl.totals.sales).toBeCloseTo(152);
    expect(rcl.companies.map((c) => c.name)).toEqual(['RCL']);
  });

  it('filters by category, counting only that category in sales and meals', () => {
    const bowls = buildReport(ORDERS, [], filters({ categoryId: 'cat_bowl' }), ctx);
    expect(bowls.orders.map((o) => o.id)).toEqual([A.id, C.id]);
    expect(bowls.totals.meals).toBe(4);
    expect(bowls.totals.sales).toBeCloseTo(99 + 270);
    expect(bowls.dishes.map((d) => d.name)).toEqual(['Salmon Poke']);
    expect(bowls.categoryLabel).toBe('Poke Bowl');
  });

  it("filters by Chef's Choice", () => {
    const chefs = buildReport(ORDERS, [], filters({ categoryId: CHEFS_CHOICE_CATEGORY.id }), ctx);
    expect(chefs.totals.orders).toBe(1);
    expect(chefs.totals.sales).toBe(80);
  });

  it('gives the categories of a report the same total as the unfiltered report', () => {
    const perCategory = ['cat_italy', 'cat_bowl', CHEFS_CHOICE_CATEGORY.id].map(
      (categoryId) => buildReport(ORDERS, [], filters({ categoryId }), ctx).totals.sales
    );
    expect(perCategory.reduce((s, n) => s + n, 0)).toBeCloseTo(report.totals.sales);
  });

  it('compares with last month', () => {
    expect(report.comparison?.label).toBe('last month');
    expect(report.comparison?.sales.previous).toBe(160);
    expect(report.comparison?.sales.pct).toBeCloseTo(((697 - 160) / 160) * 100);
  });

  it('reports no percentage when the earlier period had no sales', () => {
    const week = buildReport(ORDERS, [], filters({ period: 'this_week' }), ctx);
    expect(week.totals.sales).toBe(270);
    expect(week.comparison?.sales).toEqual({ previous: 0, pct: null });
  });

  it('uses every delivery on record for All Time, with no comparison', () => {
    const all = buildReport(ORDERS, [], filters({ period: 'all_time' }), ctx);
    expect(all.totals.orders).toBe(5);
    expect(all.comparison).toBeNull();
    expect(all.series.buckets.length).toBeGreaterThan(0);
  });

  it('draws one bar per weekday for a month and labels a single week by weekday', () => {
    expect(report.series.granularity).toBe('day');
    expect(report.series.buckets).toHaveLength(21); // weekdays in November 2026
    expect(report.series.buckets.find((b) => b.key === '2026-11-02')?.revenue).toBe(275);
    const week = buildReport(ORDERS, [], filters({ period: 'this_week' }), ctx);
    expect(week.series.buckets.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  });

  it('switches to weeks, then months, as the period grows', () => {
    expect(buildReport(ORDERS, [], filters({ period: 'last_90_days' }), ctx).series.granularity).toBe('week');
    expect(buildReport(ORDERS, [], filters({ period: 'year_to_date' }), ctx).series.granularity).toBe('month');
  });

  it('attributes an order rating to each dish in that order', () => {
    const lasagne = report.dishes.find((d) => d.name === 'Beef Lasagne')!;
    expect(lasagne.ratedOrders).toBe(2);
    expect(lasagne.avgRating).toBe(3.5);
    expect(lasagne.lowRatings).toBe(1);
    expect(report.totals.avgRating).toBe(3.5);
    expect(report.totals.lowRatedOrders).toBe(1);
    expect(report.totals.ratingResponseRate).toBe(100);
    expect(report.ratedOrders[0].stars).toBe(2);
    expect(report.ratedOrders[0].meals).toBe('1x Beef Lasagne');
  });

  it('lists available dishes nobody ordered, and not sold-out ones', () => {
    expect(report.neverOrdered.map((d) => d.name)).toEqual(['Chicken Penne', 'Tuna Poke']);
  });

  it('counts repeat customers without naming them', () => {
    expect(report.totals.uniqueCustomers).toBe(2);
    expect(report.totals.repeatCustomers).toBe(2);
  });

  it('keeps a paid order with no meals in total sales and flags it', () => {
    const empty = order('2026-11-06', 'paid_scheduled', 'Ecogra', [], 172);
    const withEmpty = buildReport([...ORDERS, empty], [], filters(), ctx);
    expect(withEmpty.totals.sales).toBeCloseTo(697 + 172);
    expect(withEmpty.ordersWithoutMeals.map((o) => o.id)).toEqual([empty.id]);
    expect(withEmpty.revenueShare.reduce((s, r) => s + r.revenue, 0)).toBeCloseTo(withEmpty.totals.sales);
    expect(withEmpty.insights.join(' ')).toContain(empty.orderNumber);
    // It has no category, so a category filter leaves it out.
    expect(buildReport([...ORDERS, empty], [], filters({ categoryId: 'cat_bowl' }), ctx).totals.sales).toBeCloseTo(369);
  });

  it('returns an empty report without dividing by zero', () => {
    const none = buildReport([], [], filters(), ctx);
    expect(none.totals.sales).toBe(0);
    expect(none.totals.avgOrderValue).toBe(0);
    expect(none.topItem).toBeNull();
    expect(none.revenueShare).toEqual([]);
    expect(none.totals.fulfilmentRate).toBeNull();
    expect(none.insights).toEqual(['No paid orders match these filters.']);
  });
});

describe('complaints in the report', () => {
  const linked = complaint({ id: 'c1', ticketRef: 'TCK-1', orderId: B.id, category: 'quality_issue', status: 'resolved', resolvedAt: '2026-11-03T16:00:00Z' });
  const general = complaint({ id: 'c2', ticketRef: 'TCK-2', orderId: null, category: 'other', companyName: 'Ecogra', createdAt: '2026-11-10T09:00:00Z' });
  const october = complaint({ id: 'c3', ticketRef: 'TCK-3', orderId: OCTOBER.id });
  const label = (key: string) => (key === 'quality_issue' ? 'Food quality' : 'Something else');
  const report = buildReport(ORDERS, [linked, general, october], filters(), ctx, label);

  it('places a complaint by its order delivery date, or by the day it was sent', () => {
    expect(report.complaintRows.map((c) => c.ticketRef)).toEqual(['TCK-2', 'TCK-1']);
    expect(report.totals.complaints).toBe(2);
    expect(report.totals.openComplaints).toBe(1);
  });

  it('names the meals in the order complained about', () => {
    const row = report.complaintRows.find((c) => c.ticketRef === 'TCK-1')!;
    expect(row.orderNumber).toBe(B.orderNumber);
    expect(row.meals).toBe('1x Beef Lasagne');
    expect(row.category).toBe('Food quality');
    expect(row.hoursToResolve).toBe(6);
    expect(report.dishes.find((d) => d.name === 'Beef Lasagne')?.complaints).toBe(1);
    expect(report.avgHoursToResolve).toBe(6);
  });

  it('ranks issue types, most common first', () => {
    expect(report.complaintsByCategory).toEqual([
      { category: 'Food quality', count: 1, open: 0 },
      { category: 'Something else', count: 1, open: 1 },
    ]);
  });

  it('follows the company and category filters', () => {
    const ecogra = buildReport(ORDERS, [linked, general], filters({ company: 'Ecogra' }), ctx, label);
    expect(ecogra.complaintRows.map((c) => c.ticketRef)).toEqual(['TCK-2']);
    const italy = buildReport(ORDERS, [linked, general], filters({ categoryId: 'cat_italy' }), ctx, label);
    expect(italy.complaintRows.map((c) => c.ticketRef)).toEqual(['TCK-1']);
    const bowls = buildReport(ORDERS, [linked, general], filters({ categoryId: 'cat_bowl' }), ctx, label);
    expect(bowls.complaintRows).toHaveLength(0);
  });
});
