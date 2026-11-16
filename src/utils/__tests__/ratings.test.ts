import { canSendRating, ratingDeadline, ratingNeedsComment, ratingState } from '../ratings';

const order = (status: any, targetDeliveryDate = '2026-11-02', rating?: number) => ({
  status,
  targetDeliveryDate,
  rating: rating ? { rating, submittedAt: '2026-11-03T10:00:00Z' } : undefined,
});

describe('ratings', () => {
  it('only delivered orders can be rated', () => {
    expect(ratingState(order('delivered'), '2026-11-03')).toBe('open');
    for (const status of ['cancelled', 'unfulfilled', 'paid_scheduled', 'out_for_delivery']) {
      expect(ratingState(order(status), '2026-11-03')).toBe('not_eligible');
    }
  });

  it('stays open for 14 days after the delivery date, then closes', () => {
    expect(ratingDeadline('2026-11-02')).toBe('2026-11-16');
    expect(ratingState(order('delivered'), '2026-11-16')).toBe('open');
    expect(ratingState(order('delivered'), '2026-11-17')).toBe('closed');
  });

  it('a sent rating is locked, even after the window', () => {
    expect(ratingState(order('delivered', '2026-11-02', 4), '2026-11-03')).toBe('rated');
    expect(ratingState(order('delivered', '2026-11-02', 2), '2027-01-01')).toBe('rated');
  });

  it('needs a comment for 1 to 3 stars only', () => {
    expect([1, 2, 3].every(ratingNeedsComment)).toBe(true);
    expect(ratingNeedsComment(4)).toBe(false);
    expect(ratingNeedsComment(5)).toBe(false);
  });

  it('can be sent straight away at 4-5 stars, and with a comment at 1-3', () => {
    expect(canSendRating(5, '')).toBe(true);
    expect(canSendRating(4, '')).toBe(true);
    expect(canSendRating(3, '   ')).toBe(false);
    expect(canSendRating(3, 'Cold on arrival')).toBe(true);
    expect(canSendRating(0, 'text')).toBe(false);
  });
});
