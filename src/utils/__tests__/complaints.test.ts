import { canRateOrder, complaintCategoryLabel, complaintEligibleOrders } from '../complaints';
import { OrderHistoryItem } from '../../types';

const order = (id: string, status: OrderHistoryItem['status'], date: string) =>
  ({ id, status, targetDeliveryDate: date, items: [] } as unknown as OrderHistoryItem);

describe('complaints', () => {
  it('gives every stored category a readable label', () => {
    expect(complaintCategoryLabel('order_not_arrived')).toBe('Order did not arrive');
    expect(complaintCategoryLabel('missing_or_wrong_meal')).toBe('Missing or wrong meal');
    expect(complaintCategoryLabel('quality_issue')).toBe('Food quality');
    expect(complaintCategoryLabel('quality')).toBe('Food quality');
    expect(complaintCategoryLabel('general')).toBe('Something else');
    expect(complaintCategoryLabel('unknown_key')).toBe('unknown_key');
  });

  it('offers only paid orders, newest delivery first', () => {
    const list = complaintEligibleOrders([
      order('a', 'delivered', '2026-11-03'),
      order('b', 'pending_payment', '2026-11-20'),
      order('c', 'cancelled', '2026-11-19'),
      order('d', 'paid_scheduled', '2026-11-12'),
      order('e', 'unfulfilled', '2026-11-05'),
    ]);
    expect(list.map((o) => o.id)).toEqual(['d', 'e', 'a']);
  });

  it('limits how many orders are offered', () => {
    const many = Array.from({ length: 10 }, (_, i) => order(String(i), 'delivered', `2026-11-${10 + i}`));
    expect(complaintEligibleOrders(many)).toHaveLength(6);
  });

  it('lets only delivered orders be rated', () => {
    expect(canRateOrder({ status: 'delivered' })).toBe(true);
    for (const status of ['cancelled', 'unfulfilled', 'paid_scheduled', 'out_for_delivery'] as const) {
      expect(canRateOrder({ status })).toBe(false);
    }
  });
});
