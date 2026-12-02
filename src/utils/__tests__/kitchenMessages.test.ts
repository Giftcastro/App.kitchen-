import {
  bodyIsClipped,
  findOrderForDate,
  formatDeliveryDay,
  formatMessageTime,
  linkFromPushData,
  linkFromUrl,
  messageDeliveryDate,
  messageLink,
  messageRecipient,
  pushTargetUrl,
} from '../kitchenMessages';
import { pushTargetUrl as serverPushTargetUrl } from '../../../supabase/functions/_shared/pushTarget';
import { OrderHistoryItem } from '../../types';

const order = (over: Partial<OrderHistoryItem>): OrderHistoryItem =>
  ({
    id: 'o1',
    orderNumber: 'ORD-1',
    targetDeliveryDate: '2026-11-16',
    status: 'paid_scheduled',
    createdAt: '2026-11-12T08:00:00Z',
    items: [],
    ...over,
  } as OrderHistoryItem);

describe('messageRecipient', () => {
  it('tags each audience from the reader\'s side, never showing their own name or email', () => {
    expect(messageRecipient({ targetAudience: 'All Companies' })).toEqual({ scope: 'kitchenco', label: 'Everyone' });
    expect(messageRecipient({ targetAudience: 'all' }).scope).toBe('kitchenco');
    expect(messageRecipient({ targetAudience: 'Intellect Design Arena' })).toEqual({
      scope: 'company',
      label: 'Your company',
    });
    expect(messageRecipient({ targetAudience: 'User: Tamryn Louw (tamryn@example.com)' })).toEqual({
      scope: 'personal',
      label: 'Just you',
    });
    expect(messageRecipient({ targetAudience: 'tamryn@example.com' }).label).toBe('Just you');
  });

  it('tags a message to customers ordering for a date', () => {
    expect(messageRecipient({ targetAudience: 'Active Clients (2026-11-16)' })).toEqual({
      scope: 'order_date',
      label: 'Your order for Monday, 16 Nov',
    });
  });
});

describe('bodyIsClipped', () => {
  it('offers "Show more" for long text and for short text over more than three lines', () => {
    expect(bodyIsClipped('Short note.')).toBe(false);
    expect(bodyIsClipped('x'.repeat(141))).toBe(true);
    expect(bodyIsClipped('Line one\nLine two\nLine three\nLine four')).toBe(true);
  });
});

describe('order links', () => {
  const orders = [
    order({ id: 'cancelled', status: 'cancelled', createdAt: '2026-11-10T08:00:00Z' }),
    order({ id: 'second', createdAt: '2026-11-13T08:00:00Z' }),
    order({ id: 'first', createdAt: '2026-11-12T08:00:00Z' }),
    order({ id: 'other-day', targetDeliveryDate: '2026-11-17' }),
  ];

  it('reads the date from the column, or from an Active Clients audience', () => {
    expect(messageDeliveryDate({ targetAudience: 'User: A (a@b.co)', deliveryDate: '2026-11-16' })).toBe('2026-11-16');
    expect(messageDeliveryDate({ targetAudience: 'Active Clients (2026-11-17)' })).toBe('2026-11-17');
    expect(messageDeliveryDate({ targetAudience: 'All Companies' })).toBeUndefined();
  });

  it("picks the customer's first paid order that day, never a cancelled one", () => {
    expect(findOrderForDate(orders, '2026-11-16')?.id).toBe('first');
    expect(findOrderForDate(orders, '2026-11-20')).toBeUndefined();
  });

  it('links "Your lunch is on its way" to that order', () => {
    const msg = { id: 'm1', targetAudience: 'User: A (a@b.co)', deliveryDate: '2026-11-16' };
    expect(messageLink(msg, orders)).toEqual({ view: 'orders', orderId: 'first', deliveryDate: '2026-11-16' });
  });

  it('still opens Orders on that day when the order is not loaded', () => {
    const msg = { id: 'm1', targetAudience: 'Active Clients (2026-11-20)' };
    expect(messageLink(msg, orders)).toEqual({ view: 'orders', orderId: undefined, deliveryDate: '2026-11-20' });
  });

  it('gives no link to a message that is not about an order', () => {
    expect(messageLink({ id: 'm2', targetAudience: 'User: A (a@b.co)' }, orders)).toBeNull();
    expect(messageLink({ id: 'm3', targetAudience: 'All Companies' }, orders)).toBeNull();
  });
});

describe('notification links', () => {
  it('matches the server and reads back what it sends', () => {
    const cases = [
      { messageId: 'm1', orderId: 'o1', deliveryDate: '2026-11-16' },
      { messageId: 'm1', deliveryDate: '2026-11-16' },
      { messageId: 'm1' },
      {},
    ];
    for (const c of cases) expect(pushTargetUrl(c)).toBe(serverPushTargetUrl(c));

    expect(linkFromUrl(pushTargetUrl(cases[0]))).toEqual({ view: 'orders', orderId: 'o1', deliveryDate: undefined });
    expect(linkFromUrl(pushTargetUrl(cases[1]))).toEqual({ view: 'orders', orderId: undefined, deliveryDate: '2026-11-16' });
    expect(linkFromUrl(pushTargetUrl(cases[2]))).toEqual({ view: 'messages', messageId: 'm1' });
    expect(linkFromUrl('https://app.example.com/messages')).toEqual({ view: 'messages', messageId: undefined });
  });

  it('reads phone notification data', () => {
    expect(linkFromPushData({ messageId: 'm1', orderId: 'o1', deliveryDate: '2026-11-16' })).toEqual({
      view: 'orders',
      orderId: 'o1',
      deliveryDate: '2026-11-16',
    });
    expect(linkFromPushData({ messageId: 'm9' })).toEqual({ view: 'messages', messageId: 'm9' });
    expect(linkFromPushData({ deliveryDate: 'not-a-date', orderId: 'o1' })).toEqual({
      view: 'orders',
      orderId: 'o1',
      deliveryDate: undefined,
    });
    expect(linkFromPushData(null)).toBeNull();
  });

  it('ignores ordinary addresses', () => {
    expect(linkFromUrl('/orders')).toBeNull();
    expect(linkFromUrl('/profile')).toBeNull();
  });
});

describe('formatting', () => {
  it('shows times in SAST', () => {
    expect(formatMessageTime('2026-11-14T08:00:00Z')).toBe('14 Nov, 10:00');
    expect(formatMessageTime('2026-11-14T22:30:00Z')).toBe('15 Nov, 00:30');
  });

  it('names the delivery day', () => {
    expect(formatDeliveryDay('2026-11-14')).toBe('Saturday, 14 Nov');
  });
});
