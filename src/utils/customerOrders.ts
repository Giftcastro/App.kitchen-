import { OrderHistoryItem, OrderStatus } from '../types';
import { formatDateISO, getNowInSAST } from './sastTime';

/** Today's date in SAST as YYYY-MM-DD, the same calendar the kitchen works to. */
export const todaySAST = (): string => formatDateISO(getNowInSAST());

/**
 * The status a customer should see. An order cannot be on its way or delivered before its
 * delivery day, so if staff marked a future order that way by mistake, the customer still
 * sees it as scheduled until its day comes.
 */
export function customerViewStatus(order: OrderHistoryItem, today: string = todaySAST()): OrderStatus {
  const isFuture = Boolean(order.targetDeliveryDate) && order.targetDeliveryDate > today;
  if (isFuture && (order.status === 'delivered' || order.status === 'out_for_delivery')) {
    return 'paid_scheduled';
  }
  return order.status;
}

/** Progress step 1-4 for the delivery tracker. */
export function customerStatusStage(status: OrderStatus): 1 | 2 | 3 | 4 {
  if (status === 'delivered') return 4;
  if (status === 'out_for_delivery') return 3;
  if (status === 'kitchen_prepping') return 2;
  return 1;
}

/**
 * History: delivered orders only. Active: every order not yet delivered.
 * Cancelled and unpaid orders are never shown. A future order wrongly marked delivered
 * stays in Active until its day. Active is soonest first; History is most recent first.
 */
export function splitCustomerOrders(
  orders: OrderHistoryItem[],
  today: string = todaySAST()
): { activeOrders: OrderHistoryItem[]; pastOrders: OrderHistoryItem[] } {
  const activeOrders: OrderHistoryItem[] = [];
  const pastOrders: OrderHistoryItem[] = [];

  for (const order of orders) {
    if (order.status === 'pending_payment' || order.status === 'cancelled') continue;
    (customerViewStatus(order, today) === 'delivered' ? pastOrders : activeOrders).push(order);
  }

  const byDate = (a: OrderHistoryItem, b: OrderHistoryItem) =>
    (a.targetDeliveryDate || '').localeCompare(b.targetDeliveryDate || '') ||
    (a.createdAt || '').localeCompare(b.createdAt || '');
  activeOrders.sort(byDate);
  pastOrders.sort((a, b) => byDate(b, a));

  return { activeOrders, pastOrders };
}
