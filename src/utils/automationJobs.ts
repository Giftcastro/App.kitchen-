/**
 * The automatic jobs admins can time and switch on or off (migration v25). The database
 * enforces the same rules; these let the Settings screen explain a mistake before saving.
 */
export type AutomationJobKey = 'kitchen_manifest' | 'preparing' | 'out_for_delivery';

export interface AutomationJob {
  key: AutomationJobKey;
  enabled: boolean;
  /** "HH:MM", SAST. */
  runAt: string;
  lastRunOn?: string;
  lastResult?: string;
}

export const AUTOMATION_JOB_INFO: Record<
  AutomationJobKey,
  { title: string; description: string; earliest: string; latest: string }
> = {
  kitchen_manifest: {
    title: 'Production sheets to the kitchen',
    description:
      'Emails the Production Sheet and Delivery Notes for the delivery day whose ordering has just closed (09:00, two weekdays ahead) to every chef, the Kitchen address and the dispatch address.',
    earliest: '09:15',
    latest: '23:55',
  },
  preparing: {
    title: '"Preparing" message to customers',
    description: "Marks today's paid orders as Preparing and tells each customer once in the app.",
    earliest: '05:00',
    latest: '11:55',
  },
  out_for_delivery: {
    title: '"Out for delivery" message to customers',
    description: "Marks today's orders Out for Delivery and tells each customer once that lunch is on its way.",
    earliest: '06:00',
    latest: '12:00',
  },
};

export const AUTOMATION_JOB_ORDER: AutomationJobKey[] = ['kitchen_manifest', 'preparing', 'out_for_delivery'];

/** "9:5", "09:05", "0905" -> "09:05"; anything else -> null. */
export function normalizeJobTime(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})[:h.]?(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Why this setting would be refused, or null when it is fine. */
export function jobTimeProblem(key: AutomationJobKey, runAt: string, enabled: boolean, jobs: AutomationJob[]): string | null {
  const time = normalizeJobTime(runAt);
  if (!time) return 'Enter the time as HH:MM, for example 09:15.';
  if (Number(time.slice(3)) % 5 !== 0) return 'Choose a time on the 5-minute mark (for example 07:00, 07:05, 07:10).';
  const { earliest, latest } = AUTOMATION_JOB_INFO[key];
  if (time < earliest || time > latest) {
    return key === 'kitchen_manifest'
      ? `Choose a time from ${earliest} to ${latest}. Ordering closes at 09:00, so an earlier time would leave out orders.`
      : `Choose a time from ${earliest} to ${latest}.`;
  }
  if (enabled && (key === 'preparing' || key === 'out_for_delivery')) {
    const other = jobs.find((j) => j.key === (key === 'preparing' ? 'out_for_delivery' : 'preparing'));
    if (other?.enabled) {
      const prep = key === 'preparing' ? time : other.runAt;
      const out = key === 'preparing' ? other.runAt : time;
      if (prep >= out) return `Preparing (${prep}) must be earlier than Out for delivery (${out}).`;
    }
  }
  return null;
}
