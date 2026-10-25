/**
 * Services/KitchenExports — Admin downloads for kitchen production & dispatch
 * Supports Production Sheets (PDF/Excel), Delivery Notes (PDF), and Invoices (PDF).
 */
import { PdfWriter, XlsxWriter, sharePdf, shareXlsx, shareText, SUPPLIER_NAME, SUPPLIER_VAT, SUPPLIER_ADDRESS } from './export';
import { OrderHistoryItem, CartItem } from '../types';

export interface AdminActiveOrderRow {
  order: OrderHistoryItem;
  companyName: string;
  locationName: string;
  customerName: string;
  deliveryDateLabel: string;
}

export interface PrepSummaryItem {
  dishName: string;
  totalQuantity: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function buildPrepSummary(orders: AdminActiveOrderRow[]): PrepSummaryItem[] {
  const totals = new Map<string, number>();
  for (const row of orders) {
    for (const item of row.order.items) {
      const name = item.menuItem.name;
      totals.set(name, (totals.get(name) ?? 0) + item.quantity);
    }
  }
  return [...totals.entries()]
    .map(([dishName, totalQuantity]) => ({ dishName, totalQuantity }))
    .sort((a, b) => b.totalQuantity - a.totalQuantity);
}

export class KitchenExports {
  constructor(
    private rows: AdminActiveOrderRow[],
    private companyFilter: string,
    private dateFilter: string
  ) {}

  private get prep(): PrepSummaryItem[] {
    return buildPrepSummary(this.rows);
  }

  private filterLine(): string {
    return `Company: ${this.companyFilter}    Date: ${this.dateFilter}`;
  }

  private fileStamp(): string {
    const date = this.dateFilter.replace(/, /g, '_').replace(/ /g, '_');
    const company = this.companyFilter.replace(/ /g, '_');
    return `${date}_${company}`;
  }

  private header(pdf: PdfWriter, title: string) {
    pdf.heading(title, 15, 2);
    pdf.text(this.filterLine(), 10);
    pdf.text(`Generated: ${new Date().toLocaleString('en-ZA')} SAST`, 9, 10);
  }

  async productionSheetPdf(): Promise<void> {
    const pdf = new PdfWriter();
    this.header(pdf, 'YOUR KITCHEN CO. — PRODUCTION SHEET');
    const prep = this.prep;
    pdf.subHeading('1. PREP TOTALS (Bulk Kitchen Quantities)', 11, 4);
    for (const item of prep) {
      pdf.mono(`  ${String(item.totalQuantity).padStart(3)} x  ${item.dishName}`, 10);
    }
    const totalMeals = prep.reduce((s, p) => s + p.totalQuantity, 0);
    pdf.mono(`  Total Meals: ${totalMeals}   |   Distinct Dishes: ${prep.length}`, 9, 12);

    pdf.subHeading('2. ORDER MANIFEST (One Line Per Recipient)', 11, 4);
    this.writeDeliveryNotes(pdf);
    await sharePdf(`Production_Sheet_${this.fileStamp()}`, pdf, 'Production Sheet');
  }

  async productionSheetExcel(): Promise<void> {
    const xlsx = new XlsxWriter();
    const prep = this.prep;

    const prepSheet = xlsx.addSheet('Prep Totals').widths(36, 12);
    prepSheet.header('Dish Name', 'Total Quantity');
    for (const item of prep) {
      prepSheet.row(item.dishName, item.totalQuantity);
    }
    prepSheet.blank();
    prepSheet.row('Total Meals', prep.reduce((s, p) => s + p.totalQuantity, 0));

    const ordersSheet = xlsx.addSheet('Orders Report').widths(18, 24, 26, 22, 30, 8, 16, 20);
    ordersSheet.header('Delivery Date', 'Company', 'Location / Floor', 'Customer', 'Dish', 'Qty', 'Order #', 'Allergy');
    for (const r of this.rows) {
      for (const item of r.order.items) {
        ordersSheet.row(
          r.order.targetDeliveryDate,
          r.companyName,
          r.order.deliveryFloor || r.locationName,
          r.customerName,
          item.menuItem.name,
          item.quantity,
          r.order.orderNumber,
          item.allergyNotes || 'None'
        );
      }
    }

    await shareXlsx(`Production_Sheet_${this.fileStamp()}`, xlsx, 'Production Sheet');
  }

  async deliveryNotesPdf(): Promise<void> {
    const pdf = new PdfWriter();
    this.header(pdf, 'YOUR KITCHEN CO. — DELIVERY NOTES & DROP-OFF LABELS');
    this.writeDeliveryNotes(pdf);
    await sharePdf(`Delivery_Notes_${this.fileStamp()}`, pdf, 'Delivery Notes');
  }

  private writeDeliveryNotes(pdf: PdfWriter): void {
    let labelCount = 0;
    const groupBy = <T>(items: T[], key: (t: T) => string): [string, T[]][] => {
      const map = new Map<string, T[]>();
      for (const item of items) {
        const k = key(item);
        map.set(k, [...(map.get(k) ?? []), item]);
      }
      return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
    };

    for (const [date, byDate] of groupBy(this.rows, (r) => r.order.targetDeliveryDate)) {
      pdf.subHeading(`SCHEDULED DROP-OFF: ${date} strictly at 12:00 PM SAST`, 11, 2);
      for (const [, byCompany] of groupBy(byDate, (r) => `${r.companyName} | ${r.locationName}`)) {
        pdf.text(`${byCompany[0].companyName} — ${byCompany[0].locationName}`, 10, 2);
        for (const [person, byPerson] of groupBy(byCompany, (r) => r.customerName)) {
          const floor = byPerson.map((r) => r.order.deliveryFloor).find((f) => f && f.trim());
          pdf.mono(`  👤 ${person}${floor ? ` [Floor: ${floor}]` : ''}`, 10);
          for (const r of byPerson) {
            for (const item of r.order.items) {
              labelCount += item.quantity;
              pdf.mono(`     [ ] ${item.quantity} x ${item.menuItem.name}  (#${r.order.orderNumber})`, 9);
              if (item.allergyNotes) {
                pdf.mono(`         ⚠️ ALLERGY ALERT: ${item.allergyNotes}`, 9);
              }
            }
          }
        }
        pdf.blank(4);
      }
    }

    const people = new Set(this.rows.map((r) => r.customerName)).size;
    pdf.rule(64);
    pdf.mono(`Total Labels: ${labelCount}   |   Total Clients: ${people}   |   Orders: ${this.rows.length}`, 9);
  }

  async invoicesPdf(): Promise<void> {
    const pdf = new PdfWriter();
    for (let i = 0; i < this.rows.length; i++) {
      if (i > 0) pdf.pageBreak();
      const r = this.rows[i];
      const o = r.order;

      pdf.heading(SUPPLIER_NAME, 14, 2);
      pdf.text(SUPPLIER_VAT, 8);
      pdf.text(SUPPLIER_ADDRESS, 8, 8);

      pdf.heading('TAX INVOICE', 16, 2);
      pdf.text(`Invoice No: ${o.taxInvoiceNumber}   Order Ref: #${o.orderNumber}   Status: PAID`, 9, 2);
      pdf.text(`Date Issued: ${o.createdAt ? o.createdAt.slice(0, 10) : o.targetDeliveryDate}   Payment: ${o.paymentMethod || 'Instant EFT'}`, 9, 8);

      pdf.subHeading('BILLED & DELIVERED TO', 10, 2);
      pdf.text(`Client: ${r.customerName}`, 9);
      pdf.text(`Corporate Account: ${r.companyName}`, 9);
      pdf.text(`Delivery Location: ${r.locationName}`, 9);
      if (o.deliveryFloor) pdf.text(`Drop-off Floor: ${o.deliveryFloor}`, 9);
      pdf.text(`Scheduled Date: ${o.deliveryDateFormatted || o.targetDeliveryDate}`, 9, 8);

      pdf.subHeading('ORDER LINE ITEMS', 10, 2);
      for (const item of o.items) {
        pdf.mono(
          `  ${item.quantity} x ${item.menuItem.name.padEnd(30)} R ${(item.unitPrice * item.quantity).toFixed(2).padStart(8)}`,
          9
        );
        if (item.allergyNotes) pdf.mono(`      ⚠️ Allergy: ${item.allergyNotes}`, 8);
      }

      pdf.blank(4);
      pdf.rule(50);
      pdf.mono(`  Meal Subtotal:                        R ${o.itemSubtotal.toFixed(2).padStart(8)}`, 9);
      if (o.discountZar && o.discountZar > 0) {
        pdf.mono(`  Company Subsidy/Discount:            -R ${o.discountZar.toFixed(2).padStart(8)}`, 9);
      }
      pdf.mono(`  Delivery Fee:                         R ${(o.deliveryFee || 0).toFixed(2).padStart(8)}`, 9);
      pdf.rule(50);
      pdf.mono(`  TOTAL PAID (Strictly 0% VAT):         R ${o.totalPaid.toFixed(2).padStart(8)}`, 10);
      pdf.blank(6);
      pdf.text('Enquiries: orders@yourkitchenco.co.za | +27 11 883 0000', 8);
    }

    await sharePdf(`Invoices_${this.fileStamp()}`, pdf, 'Invoices');
  }
}
