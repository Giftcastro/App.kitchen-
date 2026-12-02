import {
  getNowInSAST,
  formatDateISO,
  parseDateISO,
  calculateCutoffDate,
  generateWeekdayOptions,
  generate14WeekdayOptions,
  groupWeekdaysByWeek,
  customerOrderHorizon,
  CUSTOMER_VISIBLE_OPEN_DAYS,
} from '../sastTime';

describe('sastTime utilities', () => {
  describe('getNowInSAST', () => {
    it('returns a valid Date object', () => {
      const now = getNowInSAST();
      expect(now).toBeInstanceOf(Date);
      expect(isNaN(now.getTime())).toBe(false);
    });
  });

  describe('formatDateISO & parseDateISO', () => {
    it('formats date to YYYY-MM-DD correctly', () => {
      const d = new Date(2026, 8, 5); // Sep 5, 2026
      expect(formatDateISO(d)).toBe('2026-09-05');
    });

    it('parses YYYY-MM-DD string into a valid Date object', () => {
      const parsed = parseDateISO('2026-09-05');
      expect(parsed.getFullYear()).toBe(2026);
      expect(parsed.getMonth()).toBe(8); // 0-indexed September
      expect(parsed.getDate()).toBe(5);
    });
  });

  describe('calculateCutoffDate', () => {
    it('calculates 2 business days prior at 9:00 AM for Wednesday delivery (Monday 9 AM)', () => {
      // Wednesday Sep 9, 2026
      const wednesday = new Date(2026, 8, 9, 12, 0, 0);
      const cutoff = calculateCutoffDate(wednesday);

      expect(cutoff.getDay()).toBe(1); // Monday
      expect(cutoff.getDate()).toBe(7);
      expect(cutoff.getHours()).toBe(9);
      expect(cutoff.getMinutes()).toBe(0);
    });

    it('skips weekends for Monday delivery cutoff (Thursday 9 AM)', () => {
      // Monday Sep 7, 2026
      const monday = new Date(2026, 8, 7, 12, 0, 0);
      const cutoff = calculateCutoffDate(monday);

      expect(cutoff.getDay()).toBe(4); // Thursday
      expect(cutoff.getDate()).toBe(3);
      expect(cutoff.getHours()).toBe(9);
    });

    it('skips weekends for Tuesday delivery cutoff (Friday 9 AM)', () => {
      // Tuesday Sep 8, 2026
      const tuesday = new Date(2026, 8, 8, 12, 0, 0);
      const cutoff = calculateCutoffDate(tuesday);

      expect(cutoff.getDay()).toBe(5); // Friday
      expect(cutoff.getDate()).toBe(4);
      expect(cutoff.getHours()).toBe(9);
    });
  });

  describe('generateWeekdayOptions', () => {
    it('generates next 5 weekdays excluding weekends', () => {
      // Friday Sep 4, 2026 at 8:00 AM
      const reference = new Date(2026, 8, 4, 8, 0, 0);
      const options = generateWeekdayOptions(reference, 5);

      expect(options.length).toBe(5);
      // None of the options should be Saturday (6) or Sunday (0)
      options.forEach(opt => {
        expect(opt.dateString).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const d = parseDateISO(opt.dateString);
        expect(d.getDay()).not.toBe(0);
        expect(d.getDay()).not.toBe(6);
        expect(opt.cutoffDeadlineFormatted).toContain('9:00 AM SAST');
      });
    });

    it('generates next 10 weekdays by default (2 weeks max) excluding weekends', () => {
      // Friday Sep 4, 2026 at 8:00 AM
      const reference = new Date(2026, 8, 4, 8, 0, 0);
      const options = generateWeekdayOptions(reference);

      expect(options.length).toBe(10);
      options.forEach(opt => {
        expect(opt.dateString).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const d = parseDateISO(opt.dateString);
        expect(d.getDay()).not.toBe(0);
        expect(d.getDay()).not.toBe(6);
      });
    });

    it('provides backward compatible alias generate14WeekdayOptions', () => {
      expect(generate14WeekdayOptions).toBe(generateWeekdayOptions);
    });
  });

  describe('groupWeekdaysByWeek', () => {
    it('groups orderable weekdays correctly on Thursday 10 Sep after 9 AM cutoff', () => {
      // Thursday Sep 10, 2026 at 10:00 AM SAST
      const reference = new Date(2026, 8, 10, 10, 0, 0);
      const allDays = generateWeekdayOptions(reference, 14);

      // Verify Friday 11 and Monday 14 are locked
      const fri11 = allDays.find(d => d.dateString === '2026-09-11');
      const mon14 = allDays.find(d => d.dateString === '2026-09-14');
      expect(fri11?.isLocked).toBe(true);
      expect(mon14?.isLocked).toBe(true);

      const availableDays = allDays.filter(d => d.isAvailable && !d.isLocked);
      expect(availableDays.some(d => d.dateString === '2026-09-11')).toBe(false);
      expect(availableDays.some(d => d.dateString === '2026-09-14')).toBe(false);

      const groups = groupWeekdaysByWeek(availableDays.slice(0, 8), reference);

      // Group 1: Next week -> Tue 15, Wed 16, Thu 17, Fri 18 (4 days)
      expect(groups.length).toBe(2);
      expect(groups[0].label).toBe('Next week');
      expect(groups[0].days.map(d => d.dateString)).toEqual([
        '2026-09-15',
        '2026-09-16',
        '2026-09-17',
        '2026-09-18',
      ]);

      // Group 2: Week after -> Mon 21, Tue 22, Wed 23, Fri 25 (Thu 24 is SA Heritage Day holiday)
      expect(groups[1].label).toBe('Week after');
      expect(groups[1].days.map(d => d.dateString)).toEqual([
        '2026-09-21',
        '2026-09-22',
        '2026-09-23',
        '2026-09-25',
      ]);
    });

    it('keeps every visible day on Wednesday 2 Dec after cutoff, Day of Reconciliation pushing into a third week', () => {
      const reference = new Date(2026, 11, 2, 10, 0, 0);
      const visible = generateWeekdayOptions(reference, 14)
        .filter(d => d.isAvailable && !d.isLocked)
        .slice(0, CUSTOMER_VISIBLE_OPEN_DAYS);

      const groups = groupWeekdaysByWeek(visible, reference);

      expect(groups.map(g => g.label)).toEqual(['Next week', 'Week after', 'In 3 weeks']);
      expect(groups.flatMap(g => g.days).length).toBe(CUSTOMER_VISIBLE_OPEN_DAYS);
      expect(groups[2].days.map(d => d.dateString)).toEqual(['2026-12-21']);
      expect(visible[visible.length - 1].dateString).toBe(customerOrderHorizon(reference));
    });

    it('starts the week on Sunday, so the coming Monday is this week', () => {
      const sunday = new Date(2026, 11, 6, 10, 0, 0);
      const visible = generateWeekdayOptions(sunday, 14)
        .filter(d => d.isAvailable && !d.isLocked)
        .slice(0, CUSTOMER_VISIBLE_OPEN_DAYS);

      const groups = groupWeekdaysByWeek(visible, sunday);

      expect(groups[0].label).toBe('This week');
      expect(groups[0].weekOffset).toBe(0);
    });
  });
});

describe('cutoff countdown', () => {
  // Wednesday 18 Nov 2026 closes Monday 16 Nov at 09:00.
  const { minutesUntilCutoff, timeUntilCutoff, shortCutoffLabel, generateWeekdayOptions: gen } = require('../sastTime');

  it('counts days and hours to the cutoff', () => {
    expect(timeUntilCutoff('2026-11-18', new Date(2026, 10, 14, 6, 0))).toBe('2 days 3 hrs');
  });

  it('counts minutes in the last hour', () => {
    expect(minutesUntilCutoff('2026-11-18', new Date(2026, 10, 16, 8, 20))).toBe(40);
    expect(timeUntilCutoff('2026-11-18', new Date(2026, 10, 16, 8, 20))).toBe('40 min');
  });

  it('is empty once the cutoff has passed', () => {
    expect(timeUntilCutoff('2026-11-18', new Date(2026, 10, 16, 9, 0))).toBe('');
  });

  it('shortens the cutoff label', () => {
    const wed = gen(new Date(2026, 10, 12, 10, 0), 10).find((d: { dateString: string }) => d.dateString === '2026-11-18');
    expect(shortCutoffLabel(wed)).toBe('Mon 16 Nov, 9:00 AM');
  });
});
