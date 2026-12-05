import { describeActor, describeStatusChange, filterStatusLog, formatLogTime, StatusLogEntry } from '../statusLog';

const entry = (over: Partial<StatusLogEntry> = {}): StatusLogEntry => ({
  id: 1,
  orderId: 'o1',
  orderNumber: 'ORD-1',
  deliveryDate: '2026-11-26',
  companyName: 'TestCo',
  fromStatus: 'paid_scheduled',
  toStatus: 'out_for_delivery',
  actor: 'admin',
  changedBy: 'u1',
  changedByName: 'Jane Admin',
  changedAt: '2026-11-26T08:00:00Z',
  ...over,
});

describe('order status log', () => {
  it('describes each change in plain words', () => {
    expect(describeStatusChange(entry())).toBe('Paid, scheduled → Out for delivery');
    expect(describeStatusChange(entry({ fromStatus: null, toStatus: 'pending_payment' }))).toBe('Order started');
    expect(describeStatusChange(entry({ fromStatus: null, toStatus: 'paid_scheduled' }))).toBe('Created as Paid, scheduled');
    expect(describeStatusChange(entry({ fromStatus: 'kitchen_prepping', toStatus: 'mystery' }))).toBe('Preparing → mystery');
  });

  it('names the person, their role, PayFast or the automatic jobs', () => {
    expect(describeActor(entry())).toBe('Admin: Jane Admin');
    expect(describeActor(entry({ actor: 'chef', changedByName: 'Sam' }))).toBe('Kitchen staff: Sam');
    expect(describeActor(entry({ actor: 'customer', changedByName: '' }))).toBe('Customer');
    expect(describeActor(entry({ actor: 'admin', changedBy: null, changedByName: '' }))).toBe('Admin (account deleted)');
    expect(describeActor(entry({ actor: 'system', changedBy: null, fromStatus: 'pending_payment', toStatus: 'paid_scheduled' }))).toBe('PayFast');
    expect(describeActor(entry({ actor: 'system', changedBy: null, fromStatus: 'paid_scheduled', toStatus: 'kitchen_prepping' }))).toBe('Automatic job');
  });

  it('shows times in SAST', () => {
    expect(formatLogTime('2026-11-26T08:00:00Z')).toBe('26 Nov, 10:00');
  });

  it('searches order number, company, person and change', () => {
    const list = [entry(), entry({ id: 2, orderNumber: 'ORD-2', companyName: 'OtherCo', actor: 'system', changedBy: null, changedByName: '' })];
    expect(filterStatusLog(list, '')).toHaveLength(2);
    expect(filterStatusLog(list, 'ord-2').map((e) => e.id)).toEqual([2]);
    expect(filterStatusLog(list, 'jane').map((e) => e.id)).toEqual([1]);
    expect(filterStatusLog(list, 'automatic').map((e) => e.id)).toEqual([2]);
    expect(filterStatusLog(list, 'out for delivery')).toHaveLength(2);
  });
});
