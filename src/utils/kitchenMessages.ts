import { BroadcastNotification, OrderHistoryItem } from '../types';

/**
 * Kitchen Messages: one inbox for everything the kitchen sends a customer. Each message
 * says who it was addressed to, and a message about an order opens that order.
 */

export type MessageScope = 'kitchenco' | 'company' | 'order_date' | 'personal';

export interface MessageRecipient {
  scope: MessageScope;
  /** The tag on the message, worded for the person reading it: "Everyone", "Just you". */
  label: string;
}

/** Where the app should go: an order in Orders, or a message in Kitchen Messages. */
export type AppLink =
  | { view: 'orders'; orderId?: string; deliveryDate?: string }
  | { view: 'messages'; messageId?: string };

const ACTIVE_CLIENTS = /^active clients \((\d{4}-\d{2}-\d{2})\)\s*$/i;
const PERSONAL = /^user:\s*(.+)$/i;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-14" -> "Saturday, 14 Nov". */
export function formatDeliveryDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_NAMES[date.getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
}

/** Message time in SAST (UTC+2, no daylight saving): "14 Nov, 10:00". */
export function formatMessageTime(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const sast = new Date(t + 2 * 3600000);
  const hh = String(sast.getUTCHours()).padStart(2, '0');
  const mm = String(sast.getUTCMinutes()).padStart(2, '0');
  return `${sast.getUTCDate()} ${MONTHS[sast.getUTCMonth()]}, ${hh}:${mm}`;
}

/** Who a message was addressed to, from its stored audience. */
export function messageRecipient(msg: Pick<BroadcastNotification, 'targetAudience'>): MessageRecipient {
  const aud = String(msg.targetAudience || 'all').trim();
  const lower = aud.toLowerCase();
  if (lower === 'all' || lower === 'all customers' || lower === 'all companies') {
    return { scope: 'kitchenco', label: 'Everyone' };
  }
  const dated = aud.match(ACTIVE_CLIENTS);
  if (dated) {
    return { scope: 'order_date', label: `Your order for ${formatDeliveryDay(dated[1])}` };
  }
  if (PERSONAL.test(aud) || aud.includes('@')) {
    return { scope: 'personal', label: 'Just you' };
  }
  return { scope: 'company', label: 'Your company' };
}

/** Whether a message's text is long enough to be cut at three lines and needs "Show more". */
export function bodyIsClipped(body: string): boolean {
  return body.length > 140 || body.split('\n').length > 3;
}

/** The delivery date a message is about, if any. */
export function messageDeliveryDate(msg: Pick<BroadcastNotification, 'targetAudience' | 'deliveryDate'>): string | undefined {
  if (msg.deliveryDate) return msg.deliveryDate.slice(0, 10);
  const dated = String(msg.targetAudience || '').trim().match(ACTIVE_CLIENTS);
  return dated ? dated[1] : undefined;
}

const VISIBLE = (o: OrderHistoryItem) => o.status !== 'cancelled' && o.status !== 'pending_payment';

/** The customer's order a message refers to: their first paid order for that date. */
export function findOrderForDate(orders: OrderHistoryItem[], deliveryDate?: string): OrderHistoryItem | undefined {
  if (!deliveryDate) return undefined;
  return orders
    .filter((o) => o.targetDeliveryDate === deliveryDate && VISIBLE(o))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
}

/**
 * What tapping a message does. Order messages open the order (or that day's orders);
 * every other message has no link and simply opens in the inbox.
 */
export function messageLink(
  msg: Pick<BroadcastNotification, 'id' | 'targetAudience' | 'deliveryDate'>,
  orders: OrderHistoryItem[]
): AppLink | null {
  const deliveryDate = messageDeliveryDate(msg);
  if (!deliveryDate) return null;
  const order = findOrderForDate(orders, deliveryDate);
  return { view: 'orders', orderId: order?.id, deliveryDate };
}

/** Mirrors supabase/functions/_shared/pushTarget.ts. */
export function pushTargetUrl(data: { messageId?: string; orderId?: string; deliveryDate?: string }): string {
  if (data.orderId) return `/orders?order=${encodeURIComponent(data.orderId)}`;
  if (data.deliveryDate) return `/orders?date=${encodeURIComponent(data.deliveryDate)}`;
  if (data.messageId) return `/messages?message=${encodeURIComponent(data.messageId)}`;
  return '/messages';
}

/** Reads a notification's data (phone) into an app link. */
export function linkFromPushData(data: unknown): AppLink | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length < 200 ? v : undefined);
  const orderId = str(d.orderId);
  const deliveryDate = str(d.deliveryDate);
  const messageId = str(d.messageId);
  if (orderId || deliveryDate) {
    return { view: 'orders', orderId, deliveryDate: deliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) ? deliveryDate : undefined };
  }
  if (messageId) return { view: 'messages', messageId };
  if (typeof d.url === 'string') return linkFromUrl(d.url);
  return null;
}

/** Reads "/orders?order=..." or "/messages?message=..." (browser address or push url). */
export function linkFromUrl(url: string): AppLink | null {
  const match = url.match(/^(?:https?:\/\/[^/]+)?(\/[^?#]*)(?:\?([^#]*))?/i);
  if (!match) return null;
  const path = match[1].toLowerCase().replace(/\/+$/, '');
  const params: Record<string, string> = {};
  (match[2] || '').split('&').forEach((pair) => {
    const [k, v] = pair.split('=');
    if (k) {
      try {
        params[decodeURIComponent(k)] = decodeURIComponent(v || '');
      } catch {
        // ignore malformed values
      }
    }
  });
  if (path.endsWith('/orders') && (params.order || params.date)) {
    return linkFromPushData({ orderId: params.order, deliveryDate: params.date });
  }
  if (path.endsWith('/messages')) {
    return { view: 'messages', messageId: params.message || undefined };
  }
  return null;
}
