import { OrderHistoryItem, OrderStatus } from '../../types';
import {
  addDaysIso,
  customRangeProblem,
  isInDateRange,
  isValidIsoDate,
  belongsInActiveOrders,
  belongsInPastOrders,
  endOfMonthIso,
  horizonRange,
  TimingHorizon,
  fulfilmentRate,
  getTodayIsoSAST,
  isActiveOrder,
  isInTimeframe,
  mealsAndOrdersLabel,
  monthToDateSales,
  ordersWithoutMeals,
  sumMeals,
  sumRevenue,
  upcomingSales,
} from '../adminMetrics';

const order = (status: OrderStatus, date: string, quantities: number[], total: number): OrderHistoryItem =>
  ({
    status,
    targetDeliveryDate: date,
    totalPaid: total,
    items: quantities.map((quantity) => ({ quantity })),
  }) as unknown as OrderHistoryItem;

// The five orders on production when the Overview numbers were questioned.
const PRODUCTION = [
  order('delivered', '2026-10-28', [2, 1], 363.4),
  order('delivered', '2026-11-05', [1], 172),
  order('paid_scheduled', '2026-11-10', [1], 172),
  order('paid_scheduled', '2026-11-11', [], 172),
  order('paid_scheduled', '2026-11-11', [1], 194.5),
];

const TODAY = '2026-11-09';

describe('admin metrics', () => {
  afterEach(() => jest.useRealTimers());

  it('explains 4 delivered meals across 2 delivered orders', () => {
    expect(mealsAndOrdersLabel(PRODUCTION.filter((o) => o.status === 'delivered'))).toBe('4 meals · 2 orders');
  });

  it('explains 2 preparing meals across 3 preparing orders', () => {
    const preparing = PRODUCTION.filter(isActiveOrder);
    expect(mealsAndOrdersLabel(preparing)).toBe('2 meals · 3 orders');
    expect(ordersWithoutMeals(PRODUCTION)).toHaveLength(1);
  });

  it('uses singular words for one', () => {
    expect(mealsAndOrdersLabel([order('delivered', TODAY, [1], 10)])).toBe('1 meal · 1 order');
  });

  it('counts quantities, not item rows', () => {
    expect(sumMeals([order('delivered', TODAY, [2, 3], 10)])).toBe(5);
  });

  it('adds revenue', () => {
    expect(sumRevenue(PRODUCTION)).toBeCloseTo(1073.9);
  });

  it('leaves future deliveries out of month to date', () => {
    expect(sumRevenue(monthToDateSales(PRODUCTION, TODAY))).toBe(172);
  });

  it('leaves cancelled orders out of sales', () => {
    const orders = [order('cancelled', TODAY, [1], 100), order('paid_scheduled', TODAY, [1], 50)];
    expect(sumRevenue(monthToDateSales(orders, TODAY))).toBe(50);
    expect(upcomingSales(orders, TODAY)).toHaveLength(1);
  });

  it('counts only undelivered orders as active', () => {
    const statuses: OrderStatus[] = ['delivered', 'cancelled', 'unfulfilled'];
    statuses.forEach((s) => expect(isActiveOrder(order(s, TODAY, [1], 1))).toBe(false));
    expect(isActiveOrder(order('out_for_delivery', TODAY, [1], 1))).toBe(true);
  });

  it('uses the South African date just after midnight there', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-09T22:30:00Z'));
    expect(getTodayIsoSAST()).toBe('2026-11-10');
  });

  it('adds days across a month end', () => {
    expect(addDaysIso('2026-11-30', 1)).toBe('2026-12-01');
  });

  it('applies each report period', () => {
    // 9 November 2026 is a Monday.
    expect(isInTimeframe('2026-11-09', 'Today', TODAY)).toBe(true);
    expect(isInTimeframe('2026-11-10', 'Today', TODAY)).toBe(false);
    expect(isInTimeframe('2026-11-15', 'This Week', TODAY)).toBe(true);
    expect(isInTimeframe('2026-11-16', 'This Week', TODAY)).toBe(false);
    expect(isInTimeframe('2026-11-08', 'This Week', TODAY)).toBe(false);
    expect(isInTimeframe('2026-11-30', 'This Month', TODAY)).toBe(true);
    expect(isInTimeframe('2026-10-31', 'This Month', TODAY)).toBe(false);
    expect(isInTimeframe('2026-10-11', 'Last 30 Days', TODAY)).toBe(true);
    expect(isInTimeframe('2026-10-10', 'Last 30 Days', TODAY)).toBe(false);
    expect(isInTimeframe('2026-11-10', 'Last 30 Days', TODAY)).toBe(false);
  });

  it('calculates fulfilment from real outcomes only', () => {
    expect(fulfilmentRate([])).toBeNull();
    expect(fulfilmentRate([order('paid_scheduled', TODAY, [1], 1)])).toBeNull();
    expect(
      fulfilmentRate([
        order('delivered', TODAY, [1], 1),
        order('delivered', TODAY, [1], 1),
        order('delivered', TODAY, [1], 1),
        order('unfulfilled', TODAY, [1], 1),
      ])
    ).toBe(75);
  });
});

describe('Overview horizons', () => {
  const TODAY_ISO = '2026-11-10';
  const NEXT_DROP = '2026-11-11';
  const orders = [
    order('delivered', '2026-11-05', [1], 172),
    order('out_for_delivery', '2026-11-10', [1], 172),
    order('paid_scheduled', '2026-11-11', [1], 194.5),
    order('paid_scheduled', '2026-12-02', [2], 300),
  ];
  const revenueFor = (h: TimingHorizon) => {
    const { from, to } = horizonRange(h, TODAY_ISO, NEXT_DROP);
    return sumRevenue(orders.filter((o) => o.targetDeliveryDate >= from && (to === null || o.targetDeliveryDate <= to)));
  };

  it('finds the last day of the month, including February and leap years', () => {
    expect(endOfMonthIso('2026-11-10')).toBe('2026-11-30');
    expect(endOfMonthIso('2026-02-03')).toBe('2026-02-28');
    expect(endOfMonthIso('2028-02-03')).toBe('2028-02-29');
    expect(endOfMonthIso('2026-12-31')).toBe('2026-12-31');
  });

  it('never shows more for a shorter horizon than for All Upcoming', () => {
    const all = revenueFor('all_upcoming');
    expect(all).toBe(666.5);
    for (const h of ['today', 'next_drop', 'next_7_days', 'rest_of_month'] as TimingHorizon[]) {
      expect(revenueFor(h)).toBeLessThanOrEqual(all);
    }
    expect(revenueFor('rest_of_month')).toBe(366.5);
    expect(revenueFor('next_drop')).toBe(194.5);
  });
});

describe('Orders tab: Active vs Past', () => {
  const statuses: OrderStatus[] = [
    'pending_payment',
    'cancelled',
    'paid_scheduled',
    'kitchen_prepping',
    'out_for_delivery',
    'unfulfilled',
    'delivered',
  ];

  it('Active holds every paid, undelivered order, overdue ones included', () => {
    const active = statuses.filter((s) => belongsInActiveOrders(order(s, '2020-01-01', [1], 80)));
    expect(active).toEqual(['paid_scheduled', 'kitchen_prepping', 'out_for_delivery', 'unfulfilled']);
  });

  it('Past holds delivered orders only, and unpaid or cancelled checkouts appear in neither', () => {
    expect(statuses.filter((s) => belongsInPastOrders(order(s, '2026-11-02', [1], 80)))).toEqual(['delivered']);
    for (const s of ['pending_payment', 'cancelled'] as OrderStatus[]) {
      const o = order(s, '2026-11-02', [1], 80);
      expect(belongsInActiveOrders(o) || belongsInPastOrders(o)).toBe(false);
    }
  });
});

describe('custom delivery date range', () => {
  const today = '2026-11-18';

  it('accepts real dates only', () => {
    expect(isValidIsoDate('2026-11-02')).toBe(true);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-1-2')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
  });

  it('explains what is wrong with a range', () => {
    expect(customRangeProblem('', '2026-11-10', today)).toMatch(/both/);
    expect(customRangeProblem('2026-11-31', '2026-12-01', today)).toMatch(/Start date/);
    expect(customRangeProblem('2026-11-01', 'abc', today)).toMatch(/End date/);
    expect(customRangeProblem('2026-11-10', '2026-11-01', today)).toMatch(/on or before/);
    expect(customRangeProblem('2026-11-20', '2026-11-25', today)).toMatch(/future/);
    expect(customRangeProblem(' 2026-11-01 ', '2026-11-18', today)).toBeNull();
    expect(customRangeProblem('2026-11-18', '2026-11-18', today)).toBeNull();
  });

  it('includes both ends of the range', () => {
    expect(isInDateRange('2026-11-01', '2026-11-01', '2026-11-05')).toBe(true);
    expect(isInDateRange('2026-11-05', '2026-11-01', '2026-11-05')).toBe(true);
    expect(isInDateRange('2026-11-06', '2026-11-01', '2026-11-05')).toBe(false);
    expect(isInDateRange('', '2026-11-01', '2026-11-05')).toBe(false);
  });
});
