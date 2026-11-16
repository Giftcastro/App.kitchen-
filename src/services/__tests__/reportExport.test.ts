import { buildBusinessReportWorkbook, reportFileName } from '../reportExport';
import { buildReport, createCategoryResolver } from '../../utils/reportAnalytics';
import { MenuCategory, MenuItem, OrderHistoryItem } from '../../types';

const CATEGORIES = [{ id: 'cat_italy', name: 'Ciao Italy', menuType: 'standard', displayOrder: 1 }] as unknown as MenuCategory[];
const MENU = [
  { id: 'm1', name: 'Beef Lasagne', categoryId: 'cat_italy', menuType: 'standard', isAvailable: true },
  { id: 'm2', name: 'Chicken Penne', categoryId: 'cat_italy', menuType: 'standard', isAvailable: true },
] as unknown as MenuItem[];

const ORDER = {
  id: 'o1',
  orderNumber: 'ORD-001',
  userId: 'u1',
  customerName: 'Tom & <Jerry>',
  companyName: 'Ecogra',
  targetDeliveryDate: '2026-11-03',
  deliveryDateFormatted: 'Tue, 3 Nov 2026',
  status: 'delivered',
  items: [
    {
      id: 'l1',
      menuItem: { id: 'm1', name: 'Beef Lasagne', categoryId: 'cat_standard', menuType: 'standard' },
      quantity: 2,
      totalPrice: 160,
      size: 'large',
      selectedAddOns: [{ name: 'Extra Bacon', price: 15 }],
    },
  ],
  itemSubtotal: 160,
  discountZar: 10,
  deliveryFee: 25,
  vatAmount: 0,
  totalPaid: 175,
  // A formula-looking comment with a control character a customer could paste in.
  rating: { rating: 1, feedback: '=HYPERLINK("http://evil","x")\u0007 cold', submittedAt: '' },
} as unknown as OrderHistoryItem;

const COMPLAINT = {
  id: 'c1',
  ticketRef: 'TCK-9',
  customerName: 'Tom',
  companyName: 'Ecogra',
  orderId: 'o1',
  category: 'quality_issue',
  body: 'Arrived cold',
  status: 'open' as const,
  createdAt: '2026-11-03T12:00:00Z',
  resolvedAt: null,
};

const report = buildReport(
  [ORDER],
  [COMPLAINT],
  { period: 'this_month', company: null, categoryId: null },
  { todayIso: '2026-11-16', resolveCategory: createCategoryResolver(MENU, CATEGORIES), menuItems: MENU, categories: CATEGORIES },
  () => 'Food quality'
);

const workbookText = () => new TextDecoder().decode(buildBusinessReportWorkbook(report, '16/11/2026, 10:00').build());

describe('business report workbook', () => {
  it('builds a zip archive with every sheet', () => {
    const bytes = buildBusinessReportWorkbook(report, 'now').build();
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = workbookText();
    for (const sheet of ['Summary', 'Trends', 'Dish performance', 'Best and worst', 'Categories', 'Companies', 'Ratings', 'Issues', 'Orders', 'Order lines']) {
      expect(text).toContain(`<sheet name="${sheet}"`);
    }
  });

  it('carries the filters, headline figures and insights', () => {
    const text = workbookText();
    expect(text).toContain('This Month (1 Nov to 30 Nov 2026)');
    expect(text).toContain('All Companies');
    expect(text).toContain('Total sales (R)');
    expect(text).toContain('<v>175</v>');
    expect(text).toContain('Best seller: Beef Lasagne');
    expect(text).toContain('How the figures are worked out');
  });

  it('covers best and worst dishes, ratings and issues with the meals involved', () => {
    const text = workbookText();
    expect(text).toContain('Best sellers: most meals sold');
    expect(text).toContain('Slowest sellers: fewest meals sold');
    expect(text).toContain('On the menu but not ordered');
    expect(text).toContain('Chicken Penne');
    expect(text).toContain('Food quality');
    expect(text).toContain('TCK-9');
    expect(text).toContain('2x Beef Lasagne');
    expect(text).toContain('Extra Bacon');
  });

  it('writes customer text as plain text, never as a formula or broken XML', () => {
    const text = workbookText();
    expect(text).toContain('Tom &amp; &lt;Jerry&gt;');
    // The control character between ")" and " cold" is gone, and the text sits in an inline string.
    expect(text).toContain('<is><t xml:space="preserve">=HYPERLINK(&quot;http://evil&quot;,&quot;x&quot;) cold</t></is>');
    // Formulas live in <f> elements; the report writes none.
    expect(text).not.toContain('<f>');
  });

  it('names the file after the filters', () => {
    expect(reportFileName(report, '2026-11-16')).toBe('YKC_Business_Report_This_Month_2026-11-16');
    const filtered = { ...report, filters: { ...report.filters, company: 'Ecogra (Pty) Ltd' }, companyLabel: 'Ecogra (Pty) Ltd' };
    expect(reportFileName(filtered, '2026-11-16')).toBe('YKC_Business_Report_This_Month_Ecogra_Pty_Ltd_2026-11-16');
  });
});
