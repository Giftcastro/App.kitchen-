/**
 * The order status log (v28 `order_status_log`): every change of an order's status, who made
 * it and when. Written only by a database trigger, so no screen or job can skip it. Staff
 * (admins and chefs) read it in Admin > Orders > Log.
 */
import { formatMessageTime } from './kitchenMessages';

export type StatusLogActor = 'admin' | 'chef' | 'customer' | 'system';

export interface StatusLogEntry {
  id: number;
  orderId: string;
  orderNumber: string;
  deliveryDate: string | null;
  companyName: string;
  fromStatus: string | null;
  toStatus: string;
  actor: StatusLogActor;
  /** Null for the system, or once that account has been deleted. */
  changedBy: string | null;
  /** The person's name when staff can see it; empty otherwise. */
  changedByName: string;
  changedAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending_payment: 'Awaiting payment',
  paid_scheduled: 'Paid, scheduled',
  kitchen_prepping: 'Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  unfulfilled: 'Reported not delivered',
  cancelled: 'Cancelled',
};

export const logStatusLabel = (status: string | null): string =>
  status === null ? 'Created' : STATUS_LABELS[status] || status;

/** "Placed", "Paid, scheduled → Out for delivery" and so on. */
export function describeStatusChange(entry: Pick<StatusLogEntry, 'fromStatus' | 'toStatus'>): string {
  if (entry.fromStatus === null) {
    return entry.toStatus === 'pending_payment' ? 'Order started' : `Created as ${logStatusLabel(entry.toStatus)}`;
  }
  return `${logStatusLabel(entry.fromStatus)} → ${logStatusLabel(entry.toStatus)}`;
}

/**
 * Who made the change. With no signed-in person it was the system: PayFast's payment
 * notification when an unpaid order becomes paid or cancelled, otherwise a scheduled job
 * (Preparing, Out for delivery, clean-up).
 */
export function describeActor(entry: Pick<StatusLogEntry, 'actor' | 'changedBy' | 'changedByName' | 'fromStatus'>): string {
  if (entry.actor === 'system') {
    return entry.fromStatus === 'pending_payment' ? 'PayFast' : 'Automatic job';
  }
  const role = entry.actor === 'admin' ? 'Admin' : entry.actor === 'chef' ? 'Kitchen staff' : 'Customer';
  if (!entry.changedBy) return `${role} (account deleted)`;
  return entry.changedByName ? `${role}: ${entry.changedByName}` : role;
}

export const formatLogTime = formatMessageTime;

/** Entries matching an order number, company or person (case-insensitive); all when the search is empty. */
export function filterStatusLog(entries: StatusLogEntry[], search: string): StatusLogEntry[] {
  const q = search.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) =>
    [e.orderNumber, e.companyName, e.changedByName, describeActor(e), describeStatusChange(e)]
      .some((text) => text.toLowerCase().includes(q))
  );
}
