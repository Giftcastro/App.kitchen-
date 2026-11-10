import { OrderHistoryItem } from '../types';

/** What a customer can report. The key is what is stored in customer_complaints.category. */
export const COMPLAINT_CATEGORIES = [
  { key: 'order_not_arrived', label: 'Order did not arrive', needsOrder: true },
  { key: 'missing_or_wrong_meal', label: 'Missing or wrong meal', needsOrder: true },
  { key: 'quality_issue', label: 'Food quality', needsOrder: true },
  { key: 'other', label: 'Something else', needsOrder: false },
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number]['key'];

const LEGACY_LABELS: Record<string, string> = {
  quality: 'Food quality',
  general: 'Something else',
};

export const complaintCategoryLabel = (key: string): string =>
  COMPLAINT_CATEGORIES.find((c) => c.key === key)?.label || LEGACY_LABELS[key] || key;

/** Paid orders a customer can complain about, newest delivery first. */
export const complaintEligibleOrders = (orders: OrderHistoryItem[], limit = 6): OrderHistoryItem[] =>
  orders
    .filter((o) => o.status !== 'pending_payment' && o.status !== 'cancelled')
    .sort((a, b) => (b.targetDeliveryDate || '').localeCompare(a.targetDeliveryDate || ''))
    .slice(0, limit);

/** Only delivered orders can be rated; the database refuses anything else. */
export const canRateOrder = (order: Pick<OrderHistoryItem, 'status'>): boolean => order.status === 'delivered';
