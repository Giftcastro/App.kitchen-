import { addWeeks, cycleWeekForDate, mondayOf, nextOverrideMonday } from '../cycleWeek';

describe('cycleWeek', () => {
  describe('mondayOf', () => {
    it('returns the Monday of the same week, including weekends', () => {
      expect(mondayOf('2026-11-16')).toBe('2026-11-16'); // Monday
      expect(mondayOf('2026-11-20')).toBe('2026-11-16'); // Friday
      expect(mondayOf('2026-11-22')).toBe('2026-11-16'); // Sunday
      expect(mondayOf('2027-01-01')).toBe('2026-12-28'); // across a year end
    });
  });

  describe('cycleWeekForDate', () => {
    const base = [{ startsOn: '2026-11-16', weekNumber: 1 }];

    it('counts up one week every Monday and wraps after week 8', () => {
      expect(cycleWeekForDate(base, '2026-11-18')).toBe(1);
      expect(cycleWeekForDate(base, '2026-11-23')).toBe(2);
      expect(cycleWeekForDate(base, '2027-01-04')).toBe(8);
      expect(cycleWeekForDate(base, '2027-01-11')).toBe(1);
    });

    it('counts backwards before the first entry', () => {
      expect(cycleWeekForDate(base, '2026-11-13')).toBe(8);
      expect(cycleWeekForDate(base, '2026-11-02')).toBe(7);
    });

    it('continues from an override without changing earlier weeks', () => {
      const withOverride = [...base, { startsOn: '2026-11-30', weekNumber: 3 }];
      expect(cycleWeekForDate(withOverride, '2026-11-17')).toBe(1);
      expect(cycleWeekForDate(withOverride, '2026-11-24')).toBe(2);
      expect(cycleWeekForDate(withOverride, '2026-12-01')).toBe(3);
      expect(cycleWeekForDate(withOverride, '2026-12-07')).toBe(4);
      expect(cycleWeekForDate(withOverride, '2026-12-14')).toBe(5);
    });

    it('ignores entry order and falls back to week 1 with no schedule', () => {
      const unordered = [{ startsOn: '2026-11-30', weekNumber: 3 }, ...base];
      expect(cycleWeekForDate(unordered, '2026-12-07')).toBe(4);
      expect(cycleWeekForDate([], '2026-12-07')).toBe(1);
    });
  });

  describe('nextOverrideMonday', () => {
    it('is next Monday while its Thursday 09:00 cutoff is still open', () => {
      expect(nextOverrideMonday(new Date(2026, 10, 10, 12, 0))).toBe('2026-11-16'); // Tue
      expect(nextOverrideMonday(new Date(2026, 10, 12, 8, 59))).toBe('2026-11-16'); // Thu 08:59
    });

    it('moves a week later once that cutoff has passed', () => {
      expect(nextOverrideMonday(new Date(2026, 10, 12, 9, 0))).toBe('2026-11-23'); // Thu 09:00
      expect(nextOverrideMonday(new Date(2026, 10, 13, 10, 0))).toBe('2026-11-23'); // Fri
    });
  });

  it('addWeeks moves by whole weeks', () => {
    expect(addWeeks('2026-11-16', 2)).toBe('2026-11-30');
    expect(addWeeks('2026-11-16', -1)).toBe('2026-11-09');
  });
});
