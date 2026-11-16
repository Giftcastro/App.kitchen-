import { OrderHistoryItem, OrderStatus } from '../../types';
import {
  customerStatusStage,
  customerViewStatus,
  splitCustomerOrders,
} from '../customerOrders';

const TODAY = '2026-11-12';

const order = (id: string, targetDeliveryDate: string, status: OrderStatus, createdAt = '2026-11-01T08:00:00Z') =>
  ({ id, targetDeliveryDate, status, createdAt, items: [] } as unknown as OrderHistoryItem);

const ids = (list: OrderHistoryItem[]) => list.map((o) => o.id);

describe('splitCustomerOrders', () => {
  it('keeps future orders in Active even when staff marked them delivered', () => {
    const { activeOrders, pastOrders } = splitCustomerOrders(
      [order('future-delivered', '2026-11-18', 'delivered'), order('future-out', '2026-11-13', 'out_for_delivery')],
      TODAY
    );
    expect(ids(activeOrders)).toEqual(['future-out', 'future-delivered']);
    expect(pastOrders).toHaveLength(0);
  });

  it('shows only delivered orders in History; anything not delivered stays Active', () => {
    const { activeOrders, pastOrders } = splitCustomerOrders(
      [
        order('today-out', TODAY, 'out_for_delivery'),
        order('today-done', TODAY, 'delivered'),
        order('today-problem', TODAY, 'unfulfilled'),
        order('yesterday-out', '2026-11-11', 'out_for_delivery'),
      ],
      TODAY
    );
    expect(ids(activeOrders).sort()).toEqual(['today-out', 'today-problem', 'yesterday-out']);
    expect(ids(pastOrders)).toEqual(['today-done']);
  });

  it('never shows cancelled or unpaid orders', () => {
    const { activeOrders, pastOrders } = splitCustomerOrders(
      [
        order('cancelled-future', '2026-11-20', 'cancelled'),
        order('cancelled-past', '2026-11-02', 'cancelled'),
        order('unpaid', '2026-11-20', 'pending_payment'),
      ],
      TODAY
    );
    expect(activeOrders).toHaveLength(0);
    expect(pastOrders).toHaveLength(0);
  });

  it('sorts Active soonest first and History most recent first', () => {
    const { activeOrders, pastOrders } = splitCustomerOrders(
      [
        order('a-20', '2026-11-20', 'paid_scheduled'),
        order('a-13', '2026-11-13', 'paid_scheduled'),
        order('p-02', '2026-11-02', 'delivered'),
        order('p-10', '2026-11-10', 'delivered'),
      ],
      TODAY
    );
    expect(ids(activeOrders)).toEqual(['a-13', 'a-20']);
    expect(ids(pastOrders)).toEqual(['p-10', 'p-02']);
  });
});

describe('customer status display', () => {
  it('shows a future order marked delivered as scheduled', () => {
    const view = customerViewStatus(order('x', '2026-11-18', 'delivered'), TODAY);
    expect(view).toBe('paid_scheduled');
    expect(customerStatusStage(view)).toBe(1);
  });

  it('keeps the real status on or after the delivery day', () => {
    expect(customerViewStatus(order('x', TODAY, 'delivered'), TODAY)).toBe('delivered');
  });
});
