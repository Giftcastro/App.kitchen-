import { CycleWeek } from '../../types';
import {
  addWeeks,
  cycleWeekForDate,
  firstEditableMonday,
  lockMomentFor,
  lockedWeekIds,
  mondayOf,
  visibleMondays,
  weekLabel,
} from '../cycleWeek';

const week = (id: number, position = id, isActive = true): CycleWeek => ({
  id,
  position,
  title: `Week ${id}`,
  description: '',
  isActive,
});
const EIGHT = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => week(n));
const base = [{ startsOn: '2026-11-16', weekNumber: 1 }];

describe('cycleWeek', () => {
  it('mondayOf returns the Monday of the same week, including weekends', () => {
    expect(mondayOf('2026-11-16')).toBe('2026-11-16');
    expect(mondayOf('2026-11-20')).toBe('2026-11-16');
    expect(mondayOf('2026-11-22')).toBe('2026-11-16');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });

  it('addWeeks moves by whole weeks', () => {
    expect(addWeeks('2026-11-16', 2)).toBe('2026-11-30');
    expect(addWeeks('2026-11-16', -1)).toBe('2026-11-09');
  });

  describe('cycleWeekForDate', () => {
    it('counts up one week every Monday and wraps after the last week', () => {
      expect(cycleWeekForDate(base, EIGHT, '2026-11-18')).toBe(1);
      expect(cycleWeekForDate(base, EIGHT, '2026-11-23')).toBe(2);
      expect(cycleWeekForDate(base, EIGHT, '2027-01-04')).toBe(8);
      expect(cycleWeekForDate(base, EIGHT, '2027-01-11')).toBe(1);
    });

    it('counts backwards before the first entry', () => {
      expect(cycleWeekForDate(base, EIGHT, '2026-11-13')).toBe(8);
      expect(cycleWeekForDate(base, EIGHT, '2026-11-02')).toBe(7);
    });

    it('continues from a later entry without changing earlier weeks', () => {
      const withOverride = [...base, { startsOn: '2026-11-30', weekNumber: 5 }];
      expect(cycleWeekForDate(withOverride, EIGHT, '2026-11-24')).toBe(2);
      expect(cycleWeekForDate(withOverride, EIGHT, '2026-12-01')).toBe(5);
      expect(cycleWeekForDate(withOverride, EIGHT, '2026-12-07')).toBe(6);
    });

    it('follows the current order of the weeks, not their ids', () => {
      // Order 1, 3, 2, 4..8: week 3 now runs before week 2.
      const reordered = EIGHT.map((w) => (w.id === 2 ? week(2, 3) : w.id === 3 ? week(3, 2) : w));
      expect(cycleWeekForDate(base, reordered, '2026-11-23')).toBe(3);
      expect(cycleWeekForDate(base, reordered, '2026-11-30')).toBe(2);
    });

    it('skips removed weeks and shortens the cycle', () => {
      const withoutFour = EIGHT.map((w) => (w.id === 4 ? week(4, 4, false) : w));
      expect(cycleWeekForDate(base, withoutFour, '2026-12-07')).toBe(5); // 1,2,3,5
      expect(cycleWeekForDate(base, withoutFour, '2026-12-28')).toBe(8);
      expect(cycleWeekForDate(base, withoutFour, '2027-01-04')).toBe(1); // 7 weeks, then wraps
    });

    it('a pinned Monday keeps its week even if that week is later removed', () => {
      const pinned = [...base, { startsOn: '2026-11-23', weekNumber: 2 }];
      const withoutTwo = EIGHT.map((w) => (w.id === 2 ? week(2, 2, false) : w));
      expect(cycleWeekForDate(pinned, withoutTwo, '2026-11-25')).toBe(2);
      // The week after a removed anchor is the next active one.
      expect(cycleWeekForDate(pinned, withoutTwo, '2026-11-30')).toBe(3);
    });

    it('works with weeks added after the first eight', () => {
      const nine = [...EIGHT, week(9)];
      expect(cycleWeekForDate(base, nine, '2027-01-11')).toBe(9);
      expect(cycleWeekForDate(base, nine, '2027-01-18')).toBe(1);
    });

    it('falls back to the first active week without a schedule, and null without weeks', () => {
      expect(cycleWeekForDate([], EIGHT, '2026-12-07')).toBe(1);
      expect(cycleWeekForDate([], [], '2026-12-07')).toBeNull();
    });
  });

  it('labels a week by its place in the current order', () => {
    const reordered = EIGHT.map((w) => (w.id === 2 ? week(2, 3) : w.id === 3 ? week(3, 2) : w));
    expect(weekLabel(reordered, 3)).toBe('Week 2');
    expect(weekLabel(reordered, 2)).toBe('Week 3');
    expect(weekLabel(EIGHT.map((w) => (w.id === 4 ? week(4, 4, false) : w)), 4)).toBe('Week 4');
    expect(weekLabel(EIGHT, null)).toBe('No week');
  });

  describe('locks follow the customer calendar', () => {
    const wed = new Date(2026, 10, 18, 17, 0); // Wed 18 Nov 17:00 SAST
    const thuBefore = new Date(2026, 10, 19, 8, 59);
    const thuAfter = new Date(2026, 10, 19, 9, 0);

    it('customers see this week through the week of Mon 30 Nov on Wednesday', () => {
      expect(visibleMondays(wed)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
      expect(firstEditableMonday(wed)).toBe('2026-12-07');
    });

    it('Mon 7 Dec appears at Thursday 09:00, not before', () => {
      expect(firstEditableMonday(thuBefore)).toBe('2026-12-07');
      expect(firstEditableMonday(thuAfter)).toBe('2026-12-14');
    });

    it('the week of 7 Dec stays editable until Thu 19 Nov 09:00', () => {
      const moment = lockMomentFor('2026-12-07', wed);
      expect(moment && [moment.getDate(), moment.getHours()]).toEqual([19, 9]);
      expect(lockMomentFor('2026-11-30', wed)).toBeNull();
    });

    it('locks every week running on a visible Monday', () => {
      expect([...lockedWeekIds(base, EIGHT, wed)].sort()).toEqual([1, 2, 3]);
      expect([...lockedWeekIds(base, EIGHT, thuAfter)].sort()).toEqual([1, 2, 3, 4]);
    });
  });
});
