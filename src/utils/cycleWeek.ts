/**
 * The 8-week Chef's Choice rotation. Mirrors public.cycle_week_for_date and
 * public.next_cycle_override_monday in migration v17.
 *
 * Each schedule entry says "from this Monday, the rotation is on this week"; later weeks
 * count up from it (wrapping 8 -> 1). An admin override adds an entry, so weeks before it
 * keep the numbers customers already saw.
 */

import { calculateCutoffDate, formatDateISO, getNowInSAST, parseDateISO } from './sastTime';

export const CYCLE_LENGTH = 8;

export interface CycleScheduleEntry {
  /** YYYY-MM-DD, always a Monday. */
  startsOn: string;
  weekNumber: number;
}

const DAY_MS = 86400000;

/** Whole days since the epoch for a YYYY-MM-DD string, immune to device time zones. */
const toDayIndex = (dateString: string): number => {
  const [y, m, d] = dateString.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

const fromDayIndex = (index: number): string => new Date(index * DAY_MS).toISOString().slice(0, 10);

/** The Monday (YYYY-MM-DD) of the ISO week containing the date. */
export const mondayOf = (dateString: string): string => {
  const index = toDayIndex(dateString);
  // 1970-01-01 was a Thursday, so Monday is index % 7 === 4.
  const sinceMonday = (((index - 4) % 7) + 7) % 7;
  return fromDayIndex(index - sinceMonday);
};

const wrap = (n: number): number => ((((n - 1) % CYCLE_LENGTH) + CYCLE_LENGTH) % CYCLE_LENGTH) + 1;

/** The rotation week (1-8) a delivery date falls in. Week 1 when there is no schedule. */
export function cycleWeekForDate(schedule: CycleScheduleEntry[], dateString: string): number {
  if (!schedule.length || !dateString) return 1;
  const monday = mondayOf(dateString);
  const sorted = [...schedule].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const anchor = [...sorted].reverse().find((s) => s.startsOn <= monday) || sorted[0];
  const weeksApart = Math.round((toDayIndex(monday) - toDayIndex(anchor.startsOn)) / 7);
  return wrap(anchor.weekNumber + weeksApart);
}

/** The first Monday an admin override can start on: the next Monday still open for ordering. */
export function nextOverrideMonday(now: Date = getNowInSAST()): string {
  let monday = addWeeks(mondayOf(formatDateISO(now)), 1);
  while (now.getTime() >= calculateCutoffDate(parseDateISO(monday)).getTime()) {
    monday = addWeeks(monday, 1);
  }
  return monday;
}

export const addWeeks = (monday: string, weeks: number): string => fromDayIndex(toDayIndex(monday) + weeks * 7);

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mon 23 Nov" for a YYYY-MM-DD Monday. */
export const formatMondayLabel = (monday: string): string => {
  const [, m, d] = monday.split('-').map(Number);
  return `Mon ${d} ${SHORT_MONTHS[m - 1]}`;
};
