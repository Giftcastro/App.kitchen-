/**
 * The Chef's Choice rotation. Mirrors public.cycle_week_for_date, cycle_week_is_locked and
 * cycle_first_editable_monday in migration v21.
 *
 * Each schedule entry says "from this Monday, the rotation is on this week". Later weeks
 * follow the active weeks in their current order, wrapping round. Admin changes pin every
 * Monday customers can already see, so those weeks never change.
 *
 * A week is locked once a Monday it runs on has appeared in the customer calendar
 * (customerOrderHorizon). Only weeks customers cannot see yet can be restructured.
 */

import { CycleWeek } from '../types';
import { customerOrderHorizon, formatDateISO, getNowInSAST } from './sastTime';

export interface CycleScheduleEntry {
  /** YYYY-MM-DD, always a Monday. */
  startsOn: string;
  /** cycle_weeks.id */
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

export const addWeeks = (monday: string, weeks: number): string => fromDayIndex(toDayIndex(monday) + weeks * 7);

/** Active weeks in rotation order. */
export const orderedActiveWeeks = (weeks: CycleWeek[]): CycleWeek[] =>
  weeks.filter((w) => w.isActive).sort((a, b) => a.position - b.position || a.id - b.id);

/**
 * The week id a delivery date falls in, or null when there are no active weeks.
 * Without a schedule the first active week runs every week.
 */
export function cycleWeekForDate(
  schedule: CycleScheduleEntry[],
  weeks: CycleWeek[],
  dateString: string
): number | null {
  const active = orderedActiveWeeks(weeks);
  if (!dateString) return active[0]?.id ?? null;
  const monday = mondayOf(dateString);

  const sorted = [...schedule].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const anchor = [...sorted].reverse().find((s) => s.startsOn <= monday) || sorted[0];
  if (!anchor) return active[0]?.id ?? null;
  if (anchor.startsOn === monday || active.length === 0) return anchor.weekNumber;

  const anchorWeek = weeks.find((w) => w.id === anchor.weekNumber);
  const anchorActive = !!anchorWeek?.isActive;
  // How many active weeks come before the anchor in the order.
  const rank = anchorWeek
    ? active.filter((w) => w.position < anchorWeek.position || (w.position === anchorWeek.position && w.id < anchorWeek.id)).length
    : 0;

  const weeksApart = Math.round((toDayIndex(monday) - toDayIndex(anchor.startsOn)) / 7);
  const shift = !anchorActive && weeksApart > 0 ? 1 : 0;
  const n = active.length;
  const index = ((((rank + weeksApart - shift) % n) + n) % n);
  return active[index].id;
}

/** "Week 3": a week's place in the current order (1-based), or its title if removed. */
export function weekLabel(weeks: CycleWeek[], weekId: number | null): string {
  if (weekId == null) return 'No week';
  const index = orderedActiveWeeks(weeks).findIndex((w) => w.id === weekId);
  if (index >= 0) return `Week ${index + 1}`;
  return weeks.find((w) => w.id === weekId)?.title || 'Removed week';
}

/** Mondays customers can see now: this week's through the horizon's. */
export function visibleMondays(now: Date = getNowInSAST()): string[] {
  const first = mondayOf(formatDateISO(now));
  const last = mondayOf(customerOrderHorizon(now));
  const mondays: string[] = [];
  for (let m = first; m <= last; m = addWeeks(m, 1)) mondays.push(m);
  return mondays;
}

/** The first Monday customers cannot see yet: the earliest a structural change applies. */
export function firstEditableMonday(now: Date = getNowInSAST()): string {
  return addWeeks(mondayOf(customerOrderHorizon(now)), 1);
}

/** Week ids running on a Monday customers can already see. Their dishes per day are locked. */
export function lockedWeekIds(
  schedule: CycleScheduleEntry[],
  weeks: CycleWeek[],
  now: Date = getNowInSAST()
): Set<number> {
  const ids = new Set<number>();
  for (const monday of visibleMondays(now)) {
    const id = cycleWeekForDate(schedule, weeks, monday);
    if (id != null) ids.add(id);
  }
  return ids;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mon 23 Nov" for a YYYY-MM-DD Monday. */
export const formatMondayLabel = (monday: string): string => {
  const [, m, d] = monday.split('-').map(Number);
  return `Mon ${d} ${SHORT_MONTHS[m - 1]}`;
};

/**
 * When the week starting `monday` stops being editable: the moment it appears in the
 * customer calendar (normally Thursday 09:00, two and a half weeks before; earlier around
 * public holidays). Returns that moment in SAST, or null if it is already visible.
 * Cutoffs fall on the hour, so stepping the clock an hour at a time is exact.
 */
export function lockMomentFor(monday: string, now: Date = getNowInSAST()): Date | null {
  if (customerOrderHorizon(now) >= monday) return null;
  const probe = new Date(now);
  probe.setMinutes(0, 0, 0);
  for (let i = 0; i < 24 * 120; i++) {
    probe.setHours(probe.getHours() + 1);
    if (customerOrderHorizon(probe) >= monday) return new Date(probe);
  }
  return null;
}
