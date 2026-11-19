/**
 * The Reports export: one Excel workbook built from the same BusinessReport the screen shows.
 * Every sheet restates the filters, so a sheet printed or forwarded on its own is still clear
 * about what it covers.
 */
import { XLSX_STYLE, XlsxRowCell, XlsxSheet, XlsxWriter } from './export';
import { BusinessReport, DishStat, KpiChange } from '../utils/reportAnalytics';
import { vatIncluded } from '../config/business';

const money = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const one = (n: number): number => Math.round(n * 10) / 10;
const orDash = (n: number | null, digits = 2): number | string =>
  n === null ? '-' : Math.round(n * 10 ** digits) / 10 ** digits;

const STATUS_LABELS: Record<string, string> = {
  paid_scheduled: 'Preparing',
  kitchen_prepping: 'Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  unfulfilled: 'Reported not delivered',
};
const statusLabel = (status: string): string => STATUS_LABELS[status] || status;

const changeText = (change: KpiChange): string =>
  change.pct === null ? 'No earlier figure' : `${change.pct >= 0 ? '+' : ''}${change.pct.toFixed(1)}%`;

/** Sheet title, the filters it covers, and a blank row. */
function titleBlock(sheet: XlsxSheet, title: string, report: BusinessReport, note?: string) {
  sheet.styledRow([title], XLSX_STYLE.TITLE_XL, 28);
  sheet.styledRow(
    [`${report.periodLabel} (${report.rangeLabel}) · ${report.companyLabel} · ${report.categoryLabel}`],
    XLSX_STYLE.SUBTITLE_GREY
  );
  if (note) sheet.styledRow([note], XLSX_STYLE.SUBTITLE_GREY);
  sheet.blank();
}

const section = (sheet: XlsxSheet, label: string, columns: number) =>
  sheet.styledRow([label, ...Array(Math.max(columns - 1, 0)).fill('')], XLSX_STYLE.GREY_BAR, 20);

const DISH_HEADER = [
  'Rank',
  'Dish',
  'Category',
  'Meals sold',
  'Orders',
  'Sales (R)',
  'Share of sales (%)',
  'Sales per meal (R)',
  'Menu value (R)',
  'Average rating',
  'Rated orders',
  'Ratings of 2 or less',
  'Complaints',
];

const dishRow = (dish: DishStat, rank: number | string): XlsxRowCell[] => [
  rank,
  dish.name,
  dish.category,
  dish.meals,
  dish.orders,
  money(dish.revenue),
  one(dish.sharePct),
  dish.meals > 0 ? money(dish.revenue / dish.meals) : 0,
  money(dish.menuValue),
  orDash(dish.avgRating),
  dish.ratedOrders,
  { value: dish.lowRatings, style: dish.lowRatings > 0 ? XLSX_STYLE.RED_BOLD : undefined },
  { value: dish.complaints, style: dish.complaints > 0 ? XLSX_STYLE.RED_BOLD : undefined },
];

export function reportFileName(report: BusinessReport, todayIso: string): string {
  const part = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const scope = [
    part(report.periodLabel),
    report.filters.company ? part(report.companyLabel) : '',
    report.filters.categoryId ? part(report.categoryLabel) : '',
  ]
    .filter(Boolean)
    .join('_');
  return `YKC_Business_Report_${scope}_${todayIso}`;
}

export function buildBusinessReportWorkbook(report: BusinessReport, generatedAt: string): XlsxWriter {
  const xlsx = new XlsxWriter();
  const { totals, comparison } = report;
  const categoryChosen = report.filters.categoryId !== null;

  // ── 1. Summary ─────────────────────────────────────────────────────────
  const summary = xlsx.addSheet('Summary').widths(38, 22, 22, 18);
  summary.styledRow(['Your Kitchen Co. Business Report'], XLSX_STYLE.TITLE_XL, 28);
  summary.styledRow([`Generated ${generatedAt}`], XLSX_STYLE.SUBTITLE_GREY);
  summary.blank();

  section(summary, 'What this report covers', 4);
  summary.row('Delivery period', `${report.periodLabel} (${report.rangeLabel})`);
  summary.row('Company', report.companyLabel);
  summary.row('Menu category', report.categoryLabel);
  summary.blank();

  section(summary, 'Headline figures', 4);
  summary.header('Measure', 'This period', comparison ? `Compared with ${comparison.label}` : 'Earlier period', 'Change');
  const headline = (label: string, value: number, change?: KpiChange, isMoney = false) =>
    summary.styledRow([
      { value: label, style: XLSX_STYLE.BOLD },
      isMoney ? money(value) : value,
      change ? (isMoney ? money(change.previous) : change.previous) : '-',
      change ? changeText(change) : '-',
    ]);
  headline('Total sales (R)', totals.sales, comparison?.sales, true);
  headline('Paid orders', totals.orders, comparison?.orders);
  headline('Meals sold', totals.meals, comparison?.meals);
  headline('Average order value (R)', totals.avgOrderValue, comparison?.avgOrderValue, true);
  if (comparison) summary.styledRow([`Earlier period: ${comparison.rangeLabel}`], XLSX_STYLE.SUBTITLE_GREY);
  summary.blank();

  section(summary, 'Orders and delivery', 4);
  summary.row('Orders completed (delivered)', totals.delivered);
  summary.row('Orders still to deliver', totals.active);
  summary.row('Orders reported not delivered', totals.unfulfilled);
  summary.row('Delivery success (%)', orDash(totals.fulfilmentRate, 1));
  summary.row('Top item by meals sold', report.topItem ? `${report.topItem.name} (${report.topItem.meals} meals)` : '-');
  summary.row('Customers who ordered', totals.uniqueCustomers);
  summary.row('Customers who ordered more than once', totals.repeatCustomers);
  summary.blank();

  section(summary, categoryChosen ? 'Money on the orders containing this category' : 'Money', 4);
  summary.row('Delivery fees charged (R)', money(totals.deliveryFees));
  summary.row('Discounts given (R)', money(totals.discounts));
  summary.row('VAT included in amounts paid (R)', money(totals.vat));
  summary.blank();

  section(summary, 'Customer feedback', 4);
  summary.row('Average rating (of 5)', orDash(totals.avgRating));
  summary.row('Rated orders', totals.ratedOrders);
  summary.row('Delivered orders that were rated (%)', orDash(totals.ratingResponseRate, 1));
  summary.row('Orders rated 2 stars or less', totals.lowRatedOrders);
  summary.row('Complaints', totals.complaints);
  summary.row('Complaints still open', totals.openComplaints);
  summary.row('Average hours to resolve a complaint', orDash(report.avgHoursToResolve, 1));
  summary.blank();

  section(summary, 'Key insights', 4);
  report.insights.forEach((line, i) => summary.row(`${i + 1}. ${line}`));
  summary.blank();

  section(summary, 'How the figures are worked out', 4);
  [
    'Orders are counted by delivery date. Cancelled and unpaid orders are left out.',
    'Sales is what customers paid: meals and delivery fee, less any discount.',
    'Sales per dish, category and company: each order\'s payment is shared across its meals in proportion to their menu price, so these always add up to total sales.',
    'With a menu category chosen, sales and meals count that category\'s meals only.',
    'Menu value is the menu price of the meals before discounts and delivery fees.',
    'A rating or complaint belongs to a whole order, so it is counted against every meal in that order.',
    'A complaint about an order follows that order\'s delivery date. Any other complaint follows the day it was sent.',
    'Average order value is total sales divided by paid orders.',
  ].forEach((line) => summary.styledRow([line], XLSX_STYLE.SUBTITLE_GREY));

  // ── 2. Trends ──────────────────────────────────────────────────────────
  const trends = xlsx.addSheet('Trends').widths(34, 12, 12, 16, 22);
  const unit = report.series.granularity === 'day' ? 'day' : report.series.granularity === 'week' ? 'week' : 'month';
  titleBlock(trends, 'Revenue Over Time', report, `One row per delivery ${unit}.`);
  trends.header(`Delivery ${unit}`, 'Orders', 'Meals', 'Sales (R)', 'Average order value (R)');
  for (const b of report.series.buckets) {
    trends.row(b.longLabel, b.orders, b.meals, money(b.revenue), b.orders > 0 ? money(b.revenue / b.orders) : 0);
  }
  trends.styledRow(['TOTAL', totals.orders, totals.meals, money(totals.sales), money(totals.avgOrderValue)], XLSX_STYLE.BOLD);
  trends.blank();
  section(trends, 'By day of the week', 5);
  trends.header('Delivery day', 'Orders', 'Meals', 'Sales (R)', 'Share of sales (%)');
  report.weekdays
    .filter((w, i) => i < 5 || w.orders > 0)
    .forEach((w) =>
      trends.row(w.weekday, w.orders, w.meals, money(w.revenue), totals.sales > 0 ? one((w.revenue / totals.sales) * 100) : 0)
    );

  // ── 3. Dish performance ────────────────────────────────────────────────
  const dishSheet = xlsx.addSheet('Dish performance').widths(7, 44, 24, 11, 9, 13, 16, 16, 15, 14, 12, 18, 12);
  titleBlock(dishSheet, 'Dish Performance', report, 'Every dish sold, best seller first.');
  dishSheet.header(...DISH_HEADER);
  report.dishes.forEach((d, i) => dishSheet.styledRow(dishRow(d, i + 1)));
  const unattributed = report.ordersWithoutMeals.reduce((s, o) => s + (report.revenueByOrder.get(o.id) || 0), 0);
  if (unattributed > 0) {
    dishSheet.styledRow(
      ['', 'Orders recorded with no meals', '', 0, report.ordersWithoutMeals.length, money(unattributed), one((unattributed / totals.sales) * 100)],
      XLSX_STYLE.RED_TEXT
    );
  }
  dishSheet.styledRow(['', 'TOTAL', '', totals.meals, totals.orders, money(totals.sales), totals.sales > 0 ? 100 : 0], XLSX_STYLE.BOLD);
  dishSheet.styledRow(
    ['Orders is the number of orders containing the dish, so the column does not add up to the total.'],
    XLSX_STYLE.SUBTITLE_GREY
  );

  // ── 4. Best and worst ──────────────────────────────────────────────────
  const ranks = xlsx.addSheet('Best and worst').widths(7, 44, 24, 11, 9, 13, 16, 16, 15, 14, 12, 18, 12);
  titleBlock(ranks, 'Best and Worst Performing Dishes', report);
  section(ranks, 'Best sellers: most meals sold', DISH_HEADER.length);
  ranks.header(...DISH_HEADER);
  report.dishes.slice(0, 10).forEach((d, i) => ranks.styledRow(dishRow(d, i + 1)));
  ranks.blank();

  section(ranks, 'Top earners: highest sales', DISH_HEADER.length);
  ranks.header(...DISH_HEADER);
  report.dishes
    .slice()
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10)
    .forEach((d, i) => ranks.styledRow(dishRow(d, i + 1)));
  ranks.blank();

  section(ranks, 'Slowest sellers: fewest meals sold', DISH_HEADER.length);
  ranks.header(...DISH_HEADER);
  report.dishes
    .slice()
    .reverse()
    .slice(0, 10)
    .forEach((d, i) => ranks.styledRow(dishRow(d, report.dishes.length - i)));
  ranks.blank();

  section(ranks, 'Lowest rated dishes', DISH_HEADER.length);
  ranks.header(...DISH_HEADER);
  const ratedDishes = report.dishes
    .filter((d) => d.avgRating !== null)
    .sort((a, b) => (a.avgRating as number) - (b.avgRating as number) || b.ratedOrders - a.ratedOrders);
  if (ratedDishes.length === 0) ranks.row('', 'No rated orders in this report.');
  ratedDishes.slice(0, 10).forEach((d, i) => ranks.styledRow(dishRow(d, i + 1)));
  ranks.blank();

  section(ranks, 'On the menu but not ordered', DISH_HEADER.length);
  ranks.header('', 'Dish', 'Category');
  if (report.neverOrdered.length === 0) ranks.row('', 'Every available dish was ordered at least once.');
  report.neverOrdered.forEach((d) => ranks.row('', d.name, d.category));

  // ── 5. Categories ──────────────────────────────────────────────────────
  const cats = xlsx.addSheet('Categories').widths(34, 12, 10, 14, 18, 18);
  titleBlock(cats, 'Sales by Menu Category', report);
  cats.header('Category', 'Meals sold', 'Orders', 'Sales (R)', 'Share of sales (%)', 'Sales per meal (R)');
  report.categories.forEach((c) =>
    cats.row(c.name, c.meals, c.orders, money(c.revenue), one(c.sharePct), c.meals > 0 ? money(c.revenue / c.meals) : 0)
  );
  cats.blank();
  section(cats, 'Add-ons chosen', 6);
  cats.header('Add-on', 'Times chosen', '', 'Value (R)');
  if (report.addOns.length === 0) cats.row('No add-ons were chosen.');
  report.addOns.forEach((a) => cats.row(a.name, a.count, '', money(a.value)));

  // ── 6. Companies ───────────────────────────────────────────────────────
  const comps = xlsx.addSheet('Companies').widths(36, 10, 10, 14, 18, 22, 15, 13, 12);
  titleBlock(comps, 'Sales by Company', report);
  comps.header('Company', 'Orders', 'Meals', 'Sales (R)', 'Share of sales (%)', 'Average order value (R)', 'Average rating', 'Rated orders', 'Complaints');
  report.companies.forEach((c) =>
    comps.styledRow([
      c.name,
      c.orders,
      c.meals,
      money(c.revenue),
      one(c.sharePct),
      money(c.avgOrderValue),
      orDash(c.avgRating),
      c.ratedOrders,
      { value: c.complaints, style: c.complaints > 0 ? XLSX_STYLE.RED_BOLD : undefined },
    ])
  );
  comps.styledRow(['TOTAL', totals.orders, totals.meals, money(totals.sales), totals.sales > 0 ? 100 : 0, money(totals.avgOrderValue)], XLSX_STYLE.BOLD);

  // ── 7. Ratings ─────────────────────────────────────────────────────────
  const ratings = xlsx.addSheet('Ratings').widths(24, 14, 28, 26, 8, 54, 60);
  titleBlock(ratings, 'Customer Ratings', report, 'Lowest ratings first. A rating covers every meal in the order.');
  ratings.header('Stars', 'Orders', 'Share of rated orders (%)');
  report.starCounts.forEach((s) =>
    ratings.row(`${s.stars} star${s.stars === 1 ? '' : 's'}`, s.count, totals.ratedOrders > 0 ? one((s.count / totals.ratedOrders) * 100) : 0)
  );
  ratings.styledRow(['Average', orDash(totals.avgRating)], XLSX_STYLE.BOLD);
  ratings.blank();
  ratings.header('Order', 'Delivery date', 'Company', 'Customer', 'Stars', 'Meals in the order', 'Customer comment');
  if (report.ratedOrders.length === 0) ratings.row('No rated orders in this report.');
  report.ratedOrders.forEach((r) =>
    ratings.styledRow(
      [r.orderNumber, r.deliveryDate, r.company, r.customer, r.stars, r.meals, r.feedback || 'No comment left'],
      r.stars <= 2 ? XLSX_STYLE.RED_TEXT : XLSX_STYLE.DEFAULT
    )
  );

  // ── 8. Issues ──────────────────────────────────────────────────────────
  const issues = xlsx.addSheet('Issues').widths(16, 13, 26, 12, 28, 26, 24, 50, 16, 70);
  titleBlock(issues, 'Complaints and Issues', report, 'Most common issue first, then every complaint, newest first.');
  issues.header('Issue type', 'Complaints', 'Share (%)', 'Still open');
  if (report.complaintsByCategory.length === 0) issues.row('No complaints in this report.');
  report.complaintsByCategory.forEach((c) =>
    issues.styledRow([
      c.category,
      c.count,
      totals.complaints > 0 ? one((c.count / totals.complaints) * 100) : 0,
      { value: c.open, style: c.open > 0 ? XLSX_STYLE.RED_BOLD : undefined },
    ])
  );
  issues.blank();

  section(issues, 'Dishes in the orders complained about', 10);
  issues.header('Dish', 'Complaints', 'Category', 'Meals sold');
  const flagged = report.dishes.filter((d) => d.complaints > 0).sort((a, b) => b.complaints - a.complaints || b.meals - a.meals);
  if (flagged.length === 0) issues.row('No complaint in this report is linked to an order.');
  flagged.forEach((d) => issues.row(d.name, d.complaints, d.category, d.meals));
  issues.blank();

  section(issues, 'Every complaint', 10);
  issues.header('Ticket', 'Date sent', 'Issue type', 'Status', 'Company', 'Customer', 'Order', 'Meals in the order', 'Hours to resolve', 'What the customer wrote');
  report.complaintRows.forEach((c) =>
    issues.styledRow(
      [
        c.ticketRef,
        c.date,
        c.category,
        c.status === 'open' ? 'Open' : 'Resolved',
        c.company,
        c.customer,
        c.orderNumber || 'Not about one order',
        c.meals,
        orDash(c.hoursToResolve, 1),
        c.body,
      ],
      c.status === 'open' ? XLSX_STYLE.RED_TEXT : XLSX_STYLE.DEFAULT
    )
  );

  // ── 9. Orders ──────────────────────────────────────────────────────────
  const orders = xlsx.addSheet('Orders').widths(24, 14, 22, 28, 28, 8, 12, 12, 12, 10, 12, 16, 8);
  titleBlock(
    orders,
    'Orders',
    report,
    categoryChosen
      ? 'Whole-order amounts are shown. Sales in this report counts only the chosen category\'s share of each order.'
      : undefined
  );
  orders.header('Order', 'Delivery date', 'Status', 'Company', 'Customer', 'Meals', 'Subtotal', 'Discount', 'Delivery', 'VAT incl.', 'Total paid', 'Sales in report', 'Stars');
  for (const o of report.orders) {
    orders.row(
      o.orderNumber,
      o.targetDeliveryDate,
      statusLabel(o.status),
      o.companyName || 'Unassigned',
      o.customerName || (o.userId ? 'Customer' : 'Anonymised customer'),
      o.items.reduce((s, i) => s + i.quantity, 0),
      money(o.itemSubtotal || 0),
      money(o.discountZar || 0),
      money(o.deliveryFee || 0),
      money(vatIncluded(o.totalPaid || 0).vat),
      money(o.totalPaid || 0),
      money(report.revenueByOrder.get(o.id) || 0),
      o.rating?.rating ?? ''
    );
  }
  orders.styledRow(
    [
      'TOTAL',
      '',
      '',
      '',
      '',
      report.orders.reduce((s, o) => s + o.items.reduce((n, i) => n + i.quantity, 0), 0),
      money(report.orders.reduce((s, o) => s + (o.itemSubtotal || 0), 0)),
      money(totals.discounts),
      money(totals.deliveryFees),
      money(totals.vat),
      money(report.orders.reduce((s, o) => s + (o.totalPaid || 0), 0)),
      money(totals.sales),
    ],
    XLSX_STYLE.BOLD
  );

  // ── 10. Order lines (for pivot tables) ─────────────────────────────────
  const lineSheet = xlsx.addSheet('Order lines').widths(24, 14, 22, 28, 44, 24, 10, 6, 14, 13, 30, 8);
  titleBlock(lineSheet, 'Order Lines', report, 'One row per dish on an order. Use this sheet for pivot tables.');
  lineSheet.header('Order', 'Delivery date', 'Status', 'Company', 'Dish', 'Category', 'Size', 'Qty', 'Menu value (R)', 'Sales (R)', 'Choices & add-ons', 'Stars');
  report.orderLines.forEach((l) =>
    lineSheet.row(
      l.orderNumber,
      l.deliveryDate,
      statusLabel(l.status),
      l.company,
      l.dish,
      l.category,
      l.size,
      l.quantity,
      money(l.menuValue),
      money(l.revenue),
      l.addOns,
      l.orderRating ?? ''
    )
  );

  return xlsx;
}
