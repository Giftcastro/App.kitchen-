import { deliveryDateLockedOn } from '../../../supabase/functions/_shared/manifestDate';
import { calculateCutoffDate, formatDateISO, parseDateISO } from '../sastTime';

describe('kitchen manifest date', () => {
  // 9 November 2026 is a Monday.
  it.each([
    ['2026-11-09', '2026-11-11'],
    ['2026-11-10', '2026-11-12'],
    ['2026-11-11', '2026-11-13'],
    ['2026-11-12', '2026-11-16'],
    ['2026-11-13', '2026-11-17'],
  ])('at 09:00 on %s locks delivery on %s', (today, delivery) => {
    expect(deliveryDateLockedOn(today)).toBe(delivery);
  });

  it('matches the ordering cutoff on every weekday of a year', () => {
    const day = parseDateISO('2026-11-02');
    for (let i = 0; i < 365; i++, day.setDate(day.getDate() + 1)) {
      if (day.getDay() === 0 || day.getDay() === 6) continue;
      const iso = formatDateISO(day);
      expect(formatDateISO(calculateCutoffDate(parseDateISO(deliveryDateLockedOn(iso))))).toBe(iso);
    }
  });
});
