/**
 * One definition of every number on the admin screens, so they cannot disagree.
 *
 * Order: one customer's purchase for one delivery date.
 * Meal: one portion. An order holds one or more meals.
 * Revenue: what customers paid (total_amount), including the delivery fee.
 */

import { OrderHistoryItem } from '../types';
import { formatDateISO, getNowInSAST, parseDateISO } from './sastTime';

type Order = OrderHistoryItem;

export type ReportTimeframe = 'Today' | 'This Week' | 'This Month' | 'Last 30 Days';

export const getTodayIsoSAST = (): string => formatDateISO(getNowInSAST());

export function addDaysIso(iso: string, days: number): string {
  const date = parseDateISO(iso);
  date.setDate(date.getDate() + days);
  return formatDateISO(date);
}

/** The last day of the month that `iso` falls in. */
export function endOfMonthIso(iso: string): string {
  const date = parseDateISO(iso);
  return formatDateISO(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

export type TimingHorizon = 'today' | 'next_drop' | 'next_7_days' | 'rest_of_month' | 'all_upcoming';

/**
 * The delivery dates each Overview horizon covers, first and last inclusive.
 * Every horizon looks forward from today, so none can exceed All Upcoming.
 */
export function horizonRange(
  horizon: TimingHorizon,
  todayIso: string,
  nextDropIso: string
): { from: string; to: string | null } {
  if (horizon === 'today') return { from: todayIso, to: todayIso };
  if (horizon === 'next_drop') return { from: nextDropIso, to: nextDropIso };
  if (horizon === 'next_7_days') return { from: todayIso, to: addDaysIso(todayIso, 6) };
  if (horizon === 'rest_of_month') return { from: todayIso, to: endOfMonthIso(todayIso) };
  return { from: todayIso, to: null };
}

export const isPreparing =(o: Order): boolean =>
  o.status === 'paid_scheduled' || o.status === 'kitchen_prepping';
export const isOutForDelivery = (o: Order): boolean => o.status === 'out_for_delivery';
export const isDelivered = (o: Order): boolean => o.status === 'delivered';
export const isUnfulfilled = (o: Order): boolean => o.status === 'unfulfilled';

/** Still to be delivered. Equals Preparing plus Out for Delivery. */
export const isActiveOrder = (o: Order): boolean => isPreparing(o) || isOutForDelivery(o);

/** A paid order. Unpaid checkouts never reach the admin screens; cancelled ones do not count. */
export const isSale = (o: Order): boolean => o.status !== 'cancelled' && o.status !== 'pending_payment';

/** Orders > Active: paid and not yet delivered, whatever the date (overdue included). */
export const belongsInActiveOrders = (o: Order): boolean => isSale(o) && !isDelivered(o);

/** Orders > Past: delivered only. An order joins history only once marked delivered. */
export const belongsInPastOrders = (o: Order): boolean => isDelivered(o);

export const mealsInOrder = (o: Order): number => o.items.reduce((sum, item) => sum + item.quantity, 0);
export const sumMeals = (orders: Order[]): number => orders.reduce((sum, o) => sum + mealsInOrder(o), 0);
export const sumRevenue = (orders: Order[]): number => orders.reduce((sum, o) => sum + (o.totalPaid || 0), 0);

export const mealsLabel = (count: number): string => `${count} ${count === 1 ? 'meal' : 'meals'}`;
export const ordersLabel = (count: number): string => `${count} ${count === 1 ? 'order' : 'orders'}`;
export const mealsAndOrdersLabel = (orders: Order[]): string =>
  `${mealsLabel(sumMeals(orders))} · ${ordersLabel(orders.length)}`;

/** Paid orders whose delivery date is today or later. */
export const upcomingSales = (orders: Order[], todayIso: string): Order[] =>
  orders.filter((o) => isSale(o) && o.targetDeliveryDate >= todayIso);

/** Paid orders delivered, or due, from the 1st of this month up to and including today. */
export const monthToDateSales = (orders: Order[], todayIso: string): Order[] =>
  orders.filter(
    (o) =>
      isSale(o) &&
      o.targetDeliveryDate?.startsWith(todayIso.slice(0, 7)) &&
      o.targetDeliveryDate <= todayIso
  );

/** Paid orders recorded with no meals, which needs investigating. */
export const ordersWithoutMeals = (orders: Order[]): Order[] =>
  orders.filter((o) => isSale(o) && mealsInOrder(o) === 0);

/** Report periods are by delivery date, Monday to Sunday for a week. */
export function isInTimeframe(deliveryIso: string, timeframe: ReportTimeframe, todayIso: string): boolean {
  if (!deliveryIso) return false;
  if (timeframe === 'Today') return deliveryIso === todayIso;
  if (timeframe === 'This Month') return deliveryIso.startsWith(todayIso.slice(0, 7));
  if (timeframe === 'Last 30 Days') return deliveryIso >= addDaysIso(todayIso, -29) && deliveryIso <= todayIso;

  const daysSinceMonday = (parseDateISO(todayIso).getDay() + 6) % 7;
  const monday = addDaysIso(todayIso, -daysSinceMonday);
  return deliveryIso >= monday && deliveryIso <= addDaysIso(monday, 6);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written YYYY-MM-DD (rejects 2026-02-30). */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Why a custom from/to delivery range cannot be used, or null when it is fine. */
export function customRangeProblem(from: string, to: string, todayIso: string): string | null {
  const start = from.trim();
  const end = to.trim();
  if (!start || !end) return 'Enter both a start date and an end date.';
  if (!isValidIsoDate(start)) return `Start date "${start}" is not a real date. Use YYYY-MM-DD, e.g. ${todayIso}.`;
  if (!isValidIsoDate(end)) return `End date "${end}" is not a real date. Use YYYY-MM-DD, e.g. ${todayIso}.`;
  if (start > end) return 'The start date must be on or before the end date.';
  if (start > todayIso) return 'The start date is in the future. Past orders run up to today.';
  return null;
}

/** Inclusive YYYY-MM-DD range check. */
export const isInDateRange = (deliveryIso: string, from: string, to: string): boolean =>
  !!deliveryIso && deliveryIso >= from && deliveryIso <= to;

/** Delivered as a percentage of orders that were delivered or reported missing. Null if neither. */
export function fulfilmentRate(orders: Order[]): number | null {
  const delivered = orders.filter(isDelivered).length;
  const total = delivered + orders.filter(isUnfulfilled).length;
  return total === 0 ? null : (delivered / total) * 100;
}
