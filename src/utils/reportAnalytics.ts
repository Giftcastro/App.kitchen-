/**
 * Every figure on the Reports tab and in its Excel export comes from buildReport(), so the
 * screen and the workbook cannot disagree.
 *
 * Definitions
 *  - In scope: paid orders (not cancelled, not awaiting payment) whose DELIVERY date falls in
 *    the period, for the chosen company, containing at least one meal of the chosen category.
 *  - Sales: what customers paid (orders.total_amount), delivery fee included, discount removed.
 *  - Item sales: each order's payment shared across its meals in proportion to their menu
 *    price, so item, category and company figures always add up to total sales.
 *  - With a category chosen, sales and meals count that category's meals only.
 *  - A rating or complaint belongs to an order, so it is attributed to every meal in that order.
 */

import { CartItem, MenuCategory, MenuItem, OrderHistoryItem } from '../types';
import { addDaysIso, endOfMonthIso, isActiveOrder, isDelivered, isSale, isUnfulfilled } from './adminMetrics';
import { formatDateISO, parseDateISO } from './sastTime';
import { vatIncluded } from '../config/business';
import { describeOptions } from './menuOptions';

type Order = OrderHistoryItem;

// ── Periods ──────────────────────────────────────────────────────────────

export type ReportPeriod =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_30_days'
  | 'last_90_days'
  | 'year_to_date'
  | 'all_time';

export const REPORT_PERIODS: { id: ReportPeriod; label: string; hint: string }[] = [
  { id: 'today', label: 'Today', hint: "Today's deliveries" },
  { id: 'this_week', label: 'This Week', hint: 'Monday to Sunday' },
  { id: 'this_month', label: 'This Month', hint: 'The whole calendar month, scheduled deliveries included' },
  { id: 'last_month', label: 'Last Month', hint: 'The previous calendar month' },
  { id: 'last_30_days', label: 'Last 30 Days', hint: 'The 30 days up to today' },
  { id: 'last_90_days', label: 'Last 90 Days', hint: 'The 90 days up to today' },
  { id: 'year_to_date', label: 'Year to Date', hint: '1 January to today' },
  { id: 'all_time', label: 'All Time', hint: 'Every delivery on record' },
];

export const reportPeriodLabel = (period: ReportPeriod): string =>
  REPORT_PERIODS.find((p) => p.id === period)?.label ?? period;

export interface DateRange {
  /** First delivery date included, or null for no lower limit. */
  from: string | null;
  /** Last delivery date included, or null for no upper limit. */
  to: string | null;
}

const mondayOfIso = (iso: string): string => addDaysIso(iso, -((parseDateISO(iso).getDay() + 6) % 7));

const firstOfMonth = (iso: string): string => `${iso.slice(0, 7)}-01`;

/** The 1st of the month before the one `iso` falls in. */
function firstOfPreviousMonth(iso: string): string {
  const d = parseDateISO(firstOfMonth(iso));
  return formatDateISO(new Date(d.getFullYear(), d.getMonth() - 1, 1));
}

export function periodRange(period: ReportPeriod, todayIso: string): DateRange {
  switch (period) {
    case 'today':
      return { from: todayIso, to: todayIso };
    case 'this_week': {
      const monday = mondayOfIso(todayIso);
      return { from: monday, to: addDaysIso(monday, 6) };
    }
    case 'this_month':
      return { from: firstOfMonth(todayIso), to: endOfMonthIso(todayIso) };
    case 'last_month': {
      const first = firstOfPreviousMonth(todayIso);
      return { from: first, to: endOfMonthIso(first) };
    }
    case 'last_30_days':
      return { from: addDaysIso(todayIso, -29), to: todayIso };
    case 'last_90_days':
      return { from: addDaysIso(todayIso, -89), to: todayIso };
    case 'year_to_date':
      return { from: `${todayIso.slice(0, 4)}-01-01`, to: todayIso };
    default:
      return { from: null, to: null };
  }
}

/** The period each figure is compared with, or null where a comparison would mislead. */
export function previousPeriodRange(
  period: ReportPeriod,
  todayIso: string
): { range: DateRange; label: string } | null {
  const { from, to } = periodRange(period, todayIso);
  if (!from || !to) return null;
  switch (period) {
    case 'today':
      return { range: { from: addDaysIso(from, -7), to: addDaysIso(to, -7) }, label: 'same day last week' };
    case 'this_week':
      return { range: { from: addDaysIso(from, -7), to: addDaysIso(to, -7) }, label: 'last week' };
    case 'this_month':
    case 'last_month': {
      const first = firstOfPreviousMonth(from);
      return {
        range: { from: first, to: endOfMonthIso(first) },
        label: period === 'this_month' ? 'last month' : 'the month before',
      };
    }
    case 'last_30_days':
      return { range: { from: addDaysIso(from, -30), to: addDaysIso(to, -30) }, label: 'previous 30 days' };
    case 'last_90_days':
      return { range: { from: addDaysIso(from, -90), to: addDaysIso(to, -90) }, label: 'previous 90 days' };
    default:
      return null;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function formatShortDate(iso: string, withYear = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

export function rangeLabel(range: DateRange): string {
  if (!range.from || !range.to) return 'All delivery dates';
  if (range.from === range.to) return formatShortDate(range.from, true);
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${formatShortDate(range.from, !sameYear)} to ${formatShortDate(range.to, true)}`;
}

/** The South African calendar date of a UTC timestamp (SAST is UTC+2 all year). */
export function sastDateOf(isoTimestamp: string): string {
  const ms = Date.parse(isoTimestamp);
  return Number.isNaN(ms) ? '' : new Date(ms + 2 * 3600000).toISOString().slice(0, 10);
}

const inRange = (iso: string | undefined, range: DateRange): boolean =>
  !!iso && (range.from === null || iso >= range.from) && (range.to === null || iso <= range.to);

// ── Categories and companies ─────────────────────────────────────────────

export interface ReportCategory {
  id: string;
  name: string;
}

export const CHEFS_CHOICE_CATEGORY: ReportCategory = { id: 'chefs_choice', name: "Chef's Choice" };
export const OFF_MENU_CATEGORY: ReportCategory = { id: 'off_menu', name: 'No longer on the menu' };
export const UNASSIGNED_COMPANY = 'Unassigned';
export const NO_MEALS_LABEL = 'Order recorded with no meals';

export type CategoryResolver = (item: CartItem) => ReportCategory;

/**
 * Order lines store the dish, not its category, so the category is looked up from the live
 * menu by menu item id. Chef's Choice lines have no menu item and form their own category.
 */
export function createCategoryResolver(menuItems: MenuItem[], categories: MenuCategory[]): CategoryResolver {
  const itemById = new Map(menuItems.map((m) => [m.id, m]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  return (item) => {
    const live = itemById.get(item.menuItem.id);
    if (live) {
      const category = categoryById.get(live.categoryId);
      if (live.menuType === 'chefs_choice' || category?.menuType === 'chefs_choice') return CHEFS_CHOICE_CATEGORY;
      return { id: live.categoryId, name: category?.name || live.categoryName || OFF_MENU_CATEGORY.name };
    }
    if (item.menuItem.menuType === 'chefs_choice') return CHEFS_CHOICE_CATEGORY;
    const snapshot = categoryById.get(item.menuItem.categoryId);
    if (snapshot) {
      return snapshot.menuType === 'chefs_choice' ? CHEFS_CHOICE_CATEGORY : { id: snapshot.id, name: snapshot.name };
    }
    return OFF_MENU_CATEGORY;
  };
}

export function companyOfOrder(order: Order, knownCompanies: string[] = []): string {
  return (
    order.companyName ||
    knownCompanies.find((name) => name && order.companyLocation?.includes(name)) ||
    UNASSIGNED_COMPANY
  );
}

// ── Report shape ─────────────────────────────────────────────────────────

/** The fields of a customer complaint the report needs. */
export interface ReportComplaintInput {
  id: string;
  ticketRef: string;
  customerName: string;
  companyName: string;
  orderId: string | null;
  category: string;
  body: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
}

export interface ReportFilters {
  period: ReportPeriod;
  /** Company name, or null for all companies. */
  company: string | null;
  /** Category id from the resolver, or null for all categories. */
  categoryId: string | null;
}

export interface ReportContext {
  todayIso: string;
  resolveCategory: CategoryResolver;
  /** Company names used to place orders that only carry a location. */
  knownCompanies?: string[];
  /** The live menu, used to list dishes nobody ordered. */
  menuItems?: MenuItem[];
  categories?: MenuCategory[];
}

export interface ReportTotals {
  sales: number;
  orders: number;
  meals: number;
  avgOrderValue: number;
  delivered: number;
  /** Paid and still to be delivered. */
  active: number;
  /** Reported as not delivered. */
  unfulfilled: number;
  /** Delivered as a share of delivered plus reported not delivered. Null when neither. */
  fulfilmentRate: number | null;
  deliveryFees: number;
  discounts: number;
  vat: number;
  uniqueCustomers: number;
  repeatCustomers: number;
  avgRating: number | null;
  ratedOrders: number;
  lowRatedOrders: number;
  /** Rated orders as a share of delivered orders. Null when none delivered. */
  ratingResponseRate: number | null;
  complaints: number;
  openComplaints: number;
}

export interface DishStat {
  name: string;
  category: string;
  meals: number;
  orders: number;
  revenue: number;
  /** Menu price of the meals before order discounts and delivery fees. */
  menuValue: number;
  sharePct: number;
  avgRating: number | null;
  ratedOrders: number;
  lowRatings: number;
  complaints: number;
}

export interface CategoryStat {
  id: string;
  name: string;
  meals: number;
  orders: number;
  revenue: number;
  sharePct: number;
}

export interface CompanyStat {
  name: string;
  orders: number;
  meals: number;
  revenue: number;
  sharePct: number;
  avgOrderValue: number;
  avgRating: number | null;
  ratedOrders: number;
  complaints: number;
}

export interface SeriesBucket {
  key: string;
  /** Short axis label. */
  label: string;
  /** Full label for a tooltip or table row. */
  longLabel: string;
  revenue: number;
  orders: number;
  meals: number;
}

export type SeriesGranularity = 'day' | 'week' | 'month';

export interface ShareSegment {
  label: string;
  revenue: number;
  pct: number;
  isOther: boolean;
}

export interface WeekdayStat {
  weekday: string;
  orders: number;
  meals: number;
  revenue: number;
}

export interface AddOnStat {
  name: string;
  count: number;
  value: number;
}

export interface RatedOrderRow {
  orderId: string;
  orderNumber: string;
  deliveryDate: string;
  deliveryDateFormatted: string;
  company: string;
  customer: string;
  stars: number;
  feedback: string;
  meals: string;
}

export interface ComplaintRow {
  id: string;
  ticketRef: string;
  /** South African date the complaint was sent. */
  date: string;
  category: string;
  status: 'open' | 'resolved';
  company: string;
  customer: string;
  orderNumber: string;
  meals: string;
  body: string;
  hoursToResolve: number | null;
}

export interface OrderLineRow {
  orderNumber: string;
  deliveryDate: string;
  status: string;
  company: string;
  dish: string;
  category: string;
  size: string;
  quantity: number;
  menuValue: number;
  revenue: number;
  addOns: string;
  orderRating: number | null;
}

export interface KpiChange {
  previous: number;
  /** Percentage change, or null when the earlier period was zero. */
  pct: number | null;
}

export interface BusinessReport {
  filters: ReportFilters;
  periodLabel: string;
  range: DateRange;
  rangeLabel: string;
  companyLabel: string;
  categoryLabel: string;
  totals: ReportTotals;
  comparison: {
    label: string;
    rangeLabel: string;
    sales: KpiChange;
    orders: KpiChange;
    avgOrderValue: KpiChange;
    meals: KpiChange;
  } | null;
  /** Best seller by meals sold, ties broken by sales. */
  topItem: DishStat | null;
  /** Orders in scope, oldest delivery first. */
  orders: Order[];
  /** Sales in scope for each order id. */
  revenueByOrder: Map<string, number>;
  dishes: DishStat[];
  /** Menu dishes available now that nobody ordered in scope. */
  neverOrdered: { name: string; category: string }[];
  categories: CategoryStat[];
  companies: CompanyStat[];
  series: { granularity: SeriesGranularity; buckets: SeriesBucket[] };
  revenueShare: ShareSegment[];
  weekdays: WeekdayStat[];
  addOns: AddOnStat[];
  starCounts: { stars: number; count: number }[];
  ratedOrders: RatedOrderRow[];
  complaintsByCategory: { category: string; count: number; open: number }[];
  complaintRows: ComplaintRow[];
  avgHoursToResolve: number | null;
  orderLines: OrderLineRow[];
  /** Paid orders with no meals, whose sales cannot be attributed to a dish. */
  ordersWithoutMeals: Order[];
  insights: string[];
}

// ── Calculation ──────────────────────────────────────────────────────────

const pct = (part: number, whole: number): number => (whole > 0 ? (part / whole) * 100 : 0);
const cleanName = (name: string | undefined): string => (name || '').trim() || 'Unnamed dish';
const customerOf = (o: Order): string => o.customerName || (o.userId ? 'Customer' : 'Anonymised customer');

/** Shares an order's payment across its lines by menu price. Index matches order.items. */
export function attributeOrderRevenue(order: Order): number[] {
  const paid = order.totalPaid || 0;
  const lineSum = order.items.reduce((sum, item) => sum + (item.totalPrice || 0), 0);
  if (lineSum > 0) return order.items.map((item) => (paid * (item.totalPrice || 0)) / lineSum);
  const meals = order.items.reduce((sum, item) => sum + item.quantity, 0);
  return order.items.map((item) => (meals > 0 ? (paid * item.quantity) / meals : 0));
}

interface Scope {
  range: DateRange;
  company: string | null;
  categoryId: string | null;
}

interface ScopedLine {
  order: Order;
  item: CartItem;
  category: ReportCategory;
  revenue: number;
}

function scopeOrders(orders: Order[], scope: Scope, ctx: ReportContext) {
  const lines: ScopedLine[] = [];
  const scoped: Order[] = [];
  const revenueByOrder = new Map<string, number>();
  const withoutMeals: Order[] = [];

  for (const order of orders) {
    if (!isSale(order) || !inRange(order.targetDeliveryDate, scope.range)) continue;
    if (scope.company !== null && companyOfOrder(order, ctx.knownCompanies) !== scope.company) continue;

    const shares = attributeOrderRevenue(order);
    const matching: ScopedLine[] = [];
    order.items.forEach((item, i) => {
      const category = ctx.resolveCategory(item);
      if (scope.categoryId === null || category.id === scope.categoryId) {
        matching.push({ order, item, category, revenue: shares[i] });
      }
    });

    if (scope.categoryId !== null && matching.length === 0) continue;

    scoped.push(order);
    lines.push(...matching);
    // An order with no meals still counts as a sale when no category is chosen.
    const revenue = order.items.length === 0 ? order.totalPaid || 0 : matching.reduce((s, l) => s + l.revenue, 0);
    revenueByOrder.set(order.id, revenue);
    if (order.items.length === 0) withoutMeals.push(order);
  }

  scoped.sort(
    (a, b) => a.targetDeliveryDate.localeCompare(b.targetDeliveryDate) || a.orderNumber.localeCompare(b.orderNumber)
  );
  return { lines, scoped, revenueByOrder, withoutMeals };
}

function headlineTotals(orders: Order[], scope: Scope, ctx: ReportContext) {
  const { lines, scoped, revenueByOrder } = scopeOrders(orders, scope, ctx);
  const sales = scoped.reduce((sum, o) => sum + (revenueByOrder.get(o.id) || 0), 0);
  const meals = lines.reduce((sum, l) => sum + l.item.quantity, 0);
  return { sales, orders: scoped.length, meals, avgOrderValue: scoped.length > 0 ? sales / scoped.length : 0 };
}

const change = (current: number, previous: number): KpiChange => ({
  previous,
  pct: previous > 0 ? ((current - previous) / previous) * 100 : null,
});

function buildSeries(
  scoped: Order[],
  revenueByOrder: Map<string, number>,
  mealsByOrder: Map<string, number>,
  range: DateRange
): { granularity: SeriesGranularity; buckets: SeriesBucket[] } {
  if (scoped.length === 0 && (!range.from || !range.to)) return { granularity: 'day', buckets: [] };

  const from = range.from ?? scoped[0].targetDeliveryDate;
  const to = range.to ?? scoped[scoped.length - 1].targetDeliveryDate;
  const spanDays = Math.round((parseDateISO(to).getTime() - parseDateISO(from).getTime()) / 86400000) + 1;
  const granularity: SeriesGranularity = spanDays <= 31 ? 'day' : spanDays <= 183 ? 'week' : 'month';

  const keyOf = (iso: string): string =>
    granularity === 'day' ? iso : granularity === 'week' ? mondayOfIso(iso) : iso.slice(0, 7);

  const buckets = new Map<string, SeriesBucket>();
  const ensure = (key: string): SeriesBucket => {
    let bucket = buckets.get(key);
    if (!bucket) {
      const [y, m] = key.split('-').map(Number);
      // A single week reads best as Mon, Tue, Wed.
      const label =
        granularity === 'month'
          ? `${MONTHS[m - 1]} ${String(y).slice(2)}`
          : granularity === 'day' && spanDays <= 7 && spanDays > 1
          ? WEEKDAYS[(parseDateISO(key).getDay() + 6) % 7].slice(0, 3)
          : formatShortDate(key);
      const longLabel =
        granularity === 'month'
          ? `${MONTHS[m - 1]} ${y}`
          : granularity === 'week'
          ? `Week of ${formatShortDate(key, true)}`
          : `${WEEKDAYS[(parseDateISO(key).getDay() + 6) % 7]}, ${formatShortDate(key, true)}`;
      bucket = { key, label, longLabel, revenue: 0, orders: 0, meals: 0 };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  // Empty buckets are kept so a quiet week shows as a gap, not a missing bar.
  if (granularity === 'month') {
    let cursor = firstOfMonth(from);
    while (cursor <= to) {
      ensure(cursor.slice(0, 7));
      cursor = addDaysIso(endOfMonthIso(cursor), 1);
    }
  } else {
    const step = granularity === 'week' ? 7 : 1;
    for (let cursor = granularity === 'week' ? mondayOfIso(from) : from; cursor <= to; cursor = addDaysIso(cursor, step)) {
      ensure(cursor);
    }
  }

  for (const order of scoped) {
    const bucket = ensure(keyOf(order.targetDeliveryDate));
    bucket.revenue += revenueByOrder.get(order.id) || 0;
    bucket.orders += 1;
    bucket.meals += mealsByOrder.get(order.id) || 0;
  }

  let list = [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
  // The kitchen delivers on weekdays, so an empty Saturday or Sunday is not a gap worth showing.
  if (granularity === 'day') {
    list = list.filter((b) => b.orders > 0 || parseDateISO(b.key).getDay() % 6 !== 0);
  }
  return { granularity, buckets: list };
}

function buildInsights(report: Omit<BusinessReport, 'insights'>): string[] {
  const { totals, dishes, companies, categories, weekdays, complaintsByCategory, comparison } = report;
  const out: string[] = [];
  const rand = (n: number) => `R ${n.toFixed(2)}`;

  if (totals.orders === 0) return ['No paid orders match these filters.'];

  if (comparison && comparison.sales.pct !== null) {
    const diff = comparison.sales.pct;
    out.push(
      `Sales are ${diff >= 0 ? 'up' : 'down'} ${Math.abs(diff).toFixed(1)}% on ${comparison.label} ` +
        `(${rand(totals.sales)} against ${rand(comparison.sales.previous)}).`
    );
  }

  if (report.topItem) {
    out.push(
      `Best seller: ${report.topItem.name} with ${report.topItem.meals} meal(s) and ${rand(report.topItem.revenue)} ` +
        `(${report.topItem.sharePct.toFixed(1)}% of sales).`
    );
  }

  if (dishes.length >= 4) {
    const top3 = dishes.slice().sort((a, b) => b.revenue - a.revenue).slice(0, 3);
    const share = top3.reduce((s, d) => s + d.sharePct, 0);
    out.push(`The top 3 dishes bring in ${share.toFixed(0)}% of sales across ${dishes.length} dishes sold.`);
  }

  if (categories.length > 1) {
    out.push(`Strongest category: ${categories[0].name} at ${categories[0].sharePct.toFixed(0)}% of sales.`);
  }

  if (companies.length > 1) {
    const lead = companies[0];
    out.push(
      `${lead.name} is the largest account at ${lead.sharePct.toFixed(0)}% of sales` +
        (lead.sharePct >= 50 ? ', so revenue depends heavily on one client.' : '.')
    );
  }

  const busiest = weekdays.slice().sort((a, b) => b.meals - a.meals)[0];
  if (busiest && busiest.meals > 0 && weekdays.filter((w) => w.meals > 0).length > 1) {
    out.push(`Busiest delivery day: ${busiest.weekday} with ${busiest.meals} meal(s).`);
  }

  if (totals.avgRating !== null) {
    out.push(
      `Average rating ${totals.avgRating.toFixed(2)} of 5 from ${totals.ratedOrders} rated order(s)` +
        (totals.ratingResponseRate !== null
          ? `, ${totals.ratingResponseRate.toFixed(0)}% of delivered orders.`
          : '.')
    );
    const worst = dishes
      .filter((d) => d.avgRating !== null)
      .sort((a, b) => (a.avgRating as number) - (b.avgRating as number) || b.ratedOrders - a.ratedOrders)[0];
    if (worst && (worst.avgRating as number) < 4) {
      out.push(
        `Lowest rated dish: ${worst.name} at ${(worst.avgRating as number).toFixed(1)} of 5 ` +
          `from ${worst.ratedOrders} rated order(s).`
      );
    }
  } else {
    out.push('No ratings yet for these filters.');
  }

  if (totals.complaints > 0) {
    const top = complaintsByCategory[0];
    out.push(
      `${totals.complaints} complaint(s), ${totals.openComplaints} still open. ` +
        `Most common: ${top.category} (${top.count}).`
    );
    const flagged = dishes.filter((d) => d.complaints > 0).sort((a, b) => b.complaints - a.complaints)[0];
    if (flagged) out.push(`Most complaints involve orders containing ${flagged.name} (${flagged.complaints}).`);
  } else {
    out.push('No complaints for these filters.');
  }

  if (totals.fulfilmentRate !== null && totals.unfulfilled > 0) {
    out.push(
      `${totals.unfulfilled} order(s) reported as not delivered. Delivery success is ${totals.fulfilmentRate.toFixed(1)}%.`
    );
  }

  if (report.neverOrdered.length > 0) {
    out.push(`${report.neverOrdered.length} dish(es) on the menu were not ordered at all. See Best and Worst.`);
  }

  if (report.ordersWithoutMeals.length > 0) {
    out.push(
      `Data check: ${report.ordersWithoutMeals.length} paid order(s) have no meals recorded ` +
        `(${report.ordersWithoutMeals.map((o) => o.orderNumber).join(', ')}).`
    );
  }

  return out;
}

export function buildReport(
  orders: Order[],
  complaints: ReportComplaintInput[],
  filters: ReportFilters,
  ctx: ReportContext,
  complaintLabel: (key: string) => string = (key) => key
): BusinessReport {
  const range = periodRange(filters.period, ctx.todayIso);
  const scope: Scope = { range, company: filters.company, categoryId: filters.categoryId };
  const { lines, scoped, revenueByOrder, withoutMeals } = scopeOrders(orders, scope, ctx);

  const sales = scoped.reduce((sum, o) => sum + (revenueByOrder.get(o.id) || 0), 0);
  const mealsByOrder = new Map<string, number>();
  const linesByOrder = new Map<string, ScopedLine[]>();
  for (const line of lines) {
    mealsByOrder.set(line.order.id, (mealsByOrder.get(line.order.id) || 0) + line.item.quantity);
    linesByOrder.set(line.order.id, [...(linesByOrder.get(line.order.id) || []), line]);
  }
  const meals = lines.reduce((sum, l) => sum + l.item.quantity, 0);
  const mealsText = (orderId: string): string =>
    (linesByOrder.get(orderId) || []).map((l) => `${l.item.quantity}x ${cleanName(l.item.menuItem.name)}`).join(', ');

  // Complaints in scope. One about an order follows that order's delivery date, company and
  // meals; one about nothing in particular follows the day it was sent.
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const scopedComplaints: { input: ReportComplaintInput; order: Order | null }[] = [];
  for (const c of complaints) {
    const order = c.orderId ? orderById.get(c.orderId) ?? null : null;
    if (order) {
      if (!inRange(order.targetDeliveryDate, range)) continue;
      if (filters.company !== null && companyOfOrder(order, ctx.knownCompanies) !== filters.company) continue;
      if (
        filters.categoryId !== null &&
        !order.items.some((item) => ctx.resolveCategory(item).id === filters.categoryId)
      ) {
        continue;
      }
    } else {
      if (filters.categoryId !== null) continue;
      if (!inRange(sastDateOf(c.createdAt), range)) continue;
      if (filters.company !== null && (c.companyName || UNASSIGNED_COMPANY) !== filters.company) continue;
    }
    scopedComplaints.push({ input: c, order });
  }
  const complaintsByOrder = new Map<string, number>();
  for (const { order } of scopedComplaints) {
    if (order) complaintsByOrder.set(order.id, (complaintsByOrder.get(order.id) || 0) + 1);
  }

  // Dishes, categories, add-ons and the raw line table.
  type DishAcc = DishStat & { orderIds: Set<string>; ratingSum: number };
  const dishMap = new Map<string, DishAcc>();
  const categoryMap = new Map<string, CategoryStat & { orderIds: Set<string> }>();
  const addOnMap = new Map<string, AddOnStat>();
  const orderLines: OrderLineRow[] = [];

  for (const line of lines) {
    const name = cleanName(line.item.menuItem.name);
    const dishKey = `${name.toLowerCase()}|${line.category.id}`;
    let dish = dishMap.get(dishKey);
    if (!dish) {
      dish = {
        name,
        category: line.category.name,
        meals: 0,
        orders: 0,
        revenue: 0,
        menuValue: 0,
        sharePct: 0,
        avgRating: null,
        ratedOrders: 0,
        lowRatings: 0,
        complaints: 0,
        orderIds: new Set(),
        ratingSum: 0,
      };
      dishMap.set(dishKey, dish);
    }
    dish.meals += line.item.quantity;
    dish.revenue += line.revenue;
    dish.menuValue += line.item.totalPrice || 0;
    if (!dish.orderIds.has(line.order.id)) {
      dish.orderIds.add(line.order.id);
      const stars = line.order.rating?.rating;
      if (stars) {
        dish.ratingSum += stars;
        dish.ratedOrders += 1;
        if (stars <= 2) dish.lowRatings += 1;
      }
      dish.complaints += complaintsByOrder.get(line.order.id) || 0;
    }

    let category = categoryMap.get(line.category.id);
    if (!category) {
      category = { id: line.category.id, name: line.category.name, meals: 0, orders: 0, revenue: 0, sharePct: 0, orderIds: new Set() };
      categoryMap.set(line.category.id, category);
    }
    category.meals += line.item.quantity;
    category.revenue += line.revenue;
    category.orderIds.add(line.order.id);

    for (const addOn of line.item.selectedAddOns || []) {
      const key = (addOn.name || '').trim();
      if (!key) continue;
      const entry = addOnMap.get(key) || { name: key, count: 0, value: 0 };
      entry.count += line.item.quantity;
      entry.value += (Number(addOn.price) || 0) * line.item.quantity;
      addOnMap.set(key, entry);
    }

    orderLines.push({
      orderNumber: line.order.orderNumber,
      deliveryDate: line.order.targetDeliveryDate,
      status: line.order.status,
      company: companyOfOrder(line.order, ctx.knownCompanies),
      dish: name,
      category: line.category.name,
      size: line.item.size === 'large' ? 'Large' : 'Standard',
      quantity: line.item.quantity,
      menuValue: line.item.totalPrice || 0,
      revenue: line.revenue,
      addOns: [describeOptions(line.item.selectedOptions), (line.item.selectedAddOns || []).map((a) => a.name).join(', ')]
        .filter(Boolean)
        .join(' · '),
      orderRating: line.order.rating?.rating ?? null,
    });
  }

  const dishes: DishStat[] = [...dishMap.values()]
    .map(({ orderIds, ratingSum, ...dish }) => ({
      ...dish,
      orders: orderIds.size,
      sharePct: pct(dish.revenue, sales),
      avgRating: dish.ratedOrders > 0 ? ratingSum / dish.ratedOrders : null,
    }))
    .sort((a, b) => b.meals - a.meals || b.revenue - a.revenue || a.name.localeCompare(b.name));

  const categories: CategoryStat[] = [...categoryMap.values()]
    .map(({ orderIds, ...category }) => ({ ...category, orders: orderIds.size, sharePct: pct(category.revenue, sales) }))
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));

  // Companies.
  type CompanyAcc = CompanyStat & { ratingSum: number };
  const companyMap = new Map<string, CompanyAcc>();
  const companyEntry = (name: string): CompanyAcc => {
    let entry = companyMap.get(name);
    if (!entry) {
      entry = { name, orders: 0, meals: 0, revenue: 0, sharePct: 0, avgOrderValue: 0, avgRating: null, ratedOrders: 0, complaints: 0, ratingSum: 0 };
      companyMap.set(name, entry);
    }
    return entry;
  };
  for (const order of scoped) {
    const entry = companyEntry(companyOfOrder(order, ctx.knownCompanies));
    entry.orders += 1;
    entry.meals += mealsByOrder.get(order.id) || 0;
    entry.revenue += revenueByOrder.get(order.id) || 0;
    if (order.rating?.rating) {
      entry.ratingSum += order.rating.rating;
      entry.ratedOrders += 1;
    }
  }
  for (const { input, order } of scopedComplaints) {
    const name = order ? companyOfOrder(order, ctx.knownCompanies) : input.companyName || UNASSIGNED_COMPANY;
    companyEntry(name).complaints += 1;
  }
  const companies: CompanyStat[] = [...companyMap.values()]
    .map(({ ratingSum, ...c }) => ({
      ...c,
      sharePct: pct(c.revenue, sales),
      avgOrderValue: c.orders > 0 ? c.revenue / c.orders : 0,
      avgRating: c.ratedOrders > 0 ? ratingSum / c.ratedOrders : null,
    }))
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));

  // Ratings.
  const rated = scoped.filter((o) => o.rating?.rating);
  const ratedOrders: RatedOrderRow[] = rated
    .map((o) => ({
      orderId: o.id,
      orderNumber: o.orderNumber,
      deliveryDate: o.targetDeliveryDate,
      deliveryDateFormatted: o.deliveryDateFormatted || o.targetDeliveryDate,
      company: companyOfOrder(o, ctx.knownCompanies),
      customer: customerOf(o),
      stars: o.rating!.rating,
      feedback: o.rating!.feedback || '',
      meals: mealsText(o.id),
    }))
    .sort((a, b) => a.stars - b.stars || b.deliveryDate.localeCompare(a.deliveryDate));
  const starCounts = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: rated.filter((o) => o.rating!.rating === stars).length,
  }));

  // Complaints.
  const complaintRows: ComplaintRow[] = scopedComplaints
    .map(({ input, order }) => {
      const resolvedMs = input.resolvedAt ? Date.parse(input.resolvedAt) - Date.parse(input.createdAt) : NaN;
      return {
        id: input.id,
        ticketRef: input.ticketRef,
        date: sastDateOf(input.createdAt),
        category: complaintLabel(input.category),
        status: input.status,
        company: order ? companyOfOrder(order, ctx.knownCompanies) : input.companyName || UNASSIGNED_COMPANY,
        customer: input.customerName,
        orderNumber: order ? order.orderNumber : '',
        meals: order ? order.items.map((i) => `${i.quantity}x ${cleanName(i.menuItem.name)}`).join(', ') : '',
        body: input.body,
        hoursToResolve:
          input.status === 'resolved' && Number.isFinite(resolvedMs) && resolvedMs >= 0 ? resolvedMs / 3600000 : null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.ticketRef.localeCompare(b.ticketRef));
  const complaintCategoryMap = new Map<string, { category: string; count: number; open: number }>();
  for (const row of complaintRows) {
    const entry = complaintCategoryMap.get(row.category) || { category: row.category, count: 0, open: 0 };
    entry.count += 1;
    if (row.status === 'open') entry.open += 1;
    complaintCategoryMap.set(row.category, entry);
  }
  const complaintsByCategory = [...complaintCategoryMap.values()].sort(
    (a, b) => b.count - a.count || a.category.localeCompare(b.category)
  );
  const resolveTimes = complaintRows.map((r) => r.hoursToResolve).filter((h): h is number => h !== null);

  // Customers. Anonymised orders have no user and cannot be counted as a person.
  const ordersPerCustomer = new Map<string, number>();
  for (const order of scoped) {
    if (order.userId) ordersPerCustomer.set(order.userId, (ordersPerCustomer.get(order.userId) || 0) + 1);
  }

  const delivered = scoped.filter(isDelivered).length;
  const unfulfilled = scoped.filter(isUnfulfilled).length;
  const totals: ReportTotals = {
    sales,
    orders: scoped.length,
    meals,
    avgOrderValue: scoped.length > 0 ? sales / scoped.length : 0,
    delivered,
    active: scoped.filter(isActiveOrder).length,
    unfulfilled,
    fulfilmentRate: delivered + unfulfilled > 0 ? (delivered / (delivered + unfulfilled)) * 100 : null,
    deliveryFees: scoped.reduce((s, o) => s + (o.deliveryFee || 0), 0),
    discounts: scoped.reduce((s, o) => s + (o.discountZar || 0), 0),
    // Prices include VAT, so this is the VAT inside what was paid (also for orders placed
    // before v23, which stored 0).
    vat: scoped.reduce((s, o) => s + vatIncluded(o.totalPaid || 0).vat, 0),
    uniqueCustomers: ordersPerCustomer.size,
    repeatCustomers: [...ordersPerCustomer.values()].filter((n) => n > 1).length,
    avgRating: rated.length > 0 ? rated.reduce((s, o) => s + o.rating!.rating, 0) / rated.length : null,
    ratedOrders: rated.length,
    lowRatedOrders: rated.filter((o) => o.rating!.rating <= 2).length,
    ratingResponseRate: delivered > 0 ? (scoped.filter((o) => isDelivered(o) && o.rating?.rating).length / delivered) * 100 : null,
    complaints: complaintRows.length,
    openComplaints: complaintRows.filter((r) => r.status === 'open').length,
  };

  // Top 3 dishes by sales, with everything else (and any order with no meals) as Others.
  const byRevenue = dishes.filter((d) => d.revenue > 0).sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
  const leaders = byRevenue.slice(0, 3);
  const othersRevenue = sales - leaders.reduce((s, d) => s + d.revenue, 0);
  const revenueShare: ShareSegment[] = leaders.map((d) => ({
    label: d.name,
    revenue: d.revenue,
    pct: pct(d.revenue, sales),
    isOther: false,
  }));
  if (othersRevenue > 0.005) {
    revenueShare.push({ label: 'Others', revenue: othersRevenue, pct: pct(othersRevenue, sales), isOther: true });
  }

  const weekdays: WeekdayStat[] = WEEKDAYS.map((weekday) => ({ weekday, orders: 0, meals: 0, revenue: 0 }));
  for (const order of scoped) {
    const day = weekdays[(parseDateISO(order.targetDeliveryDate).getDay() + 6) % 7];
    day.orders += 1;
    day.meals += mealsByOrder.get(order.id) || 0;
    day.revenue += revenueByOrder.get(order.id) || 0;
  }

  const soldNames = new Set(dishes.map((d) => d.name.toLowerCase()));
  const categoryNames = new Map((ctx.categories || []).map((c) => [c.id, c.name]));
  const neverOrdered = (ctx.menuItems || [])
    .filter(
      (m) =>
        m.menuType === 'standard' &&
        m.isAvailable !== false &&
        (filters.categoryId === null || m.categoryId === filters.categoryId) &&
        !soldNames.has(cleanName(m.name).toLowerCase())
    )
    .map((m) => ({ name: cleanName(m.name), category: categoryNames.get(m.categoryId) || m.categoryName || '' }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  const previous = previousPeriodRange(filters.period, ctx.todayIso);
  let comparison: BusinessReport['comparison'] = null;
  if (previous) {
    const before = headlineTotals(orders, { ...scope, range: previous.range }, ctx);
    comparison = {
      label: previous.label,
      rangeLabel: rangeLabel(previous.range),
      sales: change(totals.sales, before.sales),
      orders: change(totals.orders, before.orders),
      avgOrderValue: change(totals.avgOrderValue, before.avgOrderValue),
      meals: change(totals.meals, before.meals),
    };
  }

  const categoryLabel =
    filters.categoryId === null
      ? 'All Categories'
      : categories[0]?.name ||
        categoryNames.get(filters.categoryId) ||
        [CHEFS_CHOICE_CATEGORY, OFF_MENU_CATEGORY].find((c) => c.id === filters.categoryId)?.name ||
        'Selected category';

  const report: Omit<BusinessReport, 'insights'> = {
    filters,
    periodLabel: reportPeriodLabel(filters.period),
    range,
    rangeLabel: rangeLabel(range),
    companyLabel: filters.company ?? 'All Companies',
    categoryLabel,
    totals,
    comparison,
    topItem: dishes[0] ?? null,
    orders: scoped,
    revenueByOrder,
    dishes,
    neverOrdered,
    categories,
    companies,
    series: buildSeries(scoped, revenueByOrder, mealsByOrder, range),
    revenueShare,
    weekdays,
    addOns: [...addOnMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    starCounts,
    ratedOrders,
    complaintsByCategory,
    complaintRows,
    avgHoursToResolve: resolveTimes.length > 0 ? resolveTimes.reduce((s, h) => s + h, 0) / resolveTimes.length : null,
    orderLines,
    ordersWithoutMeals: withoutMeals,
  };

  return { ...report, insights: buildInsights(report) };
}
