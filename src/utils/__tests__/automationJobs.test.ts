import { AutomationJob, jobTimeProblem, normalizeJobTime } from '../automationJobs';

const jobs: AutomationJob[] = [
  { key: 'kitchen_manifest', enabled: true, runAt: '09:15' },
  { key: 'preparing', enabled: true, runAt: '07:00' },
  { key: 'out_for_delivery', enabled: true, runAt: '10:00' },
];

describe('automatic job times', () => {
  it('reads common ways of typing a time', () => {
    expect(normalizeJobTime('9:15')).toBe('09:15');
    expect(normalizeJobTime('0915')).toBe('09:15');
    expect(normalizeJobTime('09h15')).toBe('09:15');
    expect(normalizeJobTime('24:00')).toBeNull();
    expect(normalizeJobTime('nine')).toBeNull();
  });

  it('keeps the manifest after the 09:00 cutoff on the same day', () => {
    expect(jobTimeProblem('kitchen_manifest', '01:00', true, jobs)).toMatch(/closes at 09:00/);
    expect(jobTimeProblem('kitchen_manifest', '09:10', true, jobs)).toMatch(/09:15/);
    expect(jobTimeProblem('kitchen_manifest', '09:15', true, jobs)).toBeNull();
  });

  it('needs the 5-minute mark', () => {
    expect(jobTimeProblem('out_for_delivery', '10:07', true, jobs)).toMatch(/5-minute/);
  });

  it('keeps out for delivery by noon', () => {
    expect(jobTimeProblem('out_for_delivery', '12:00', true, jobs)).toBeNull();
    expect(jobTimeProblem('out_for_delivery', '12:05', true, jobs)).toMatch(/06:00 to 12:00/);
  });

  it('keeps Preparing before Out for delivery when both are on', () => {
    expect(jobTimeProblem('preparing', '10:00', true, jobs)).toMatch(/must be earlier/);
    expect(jobTimeProblem('out_for_delivery', '06:30', true, jobs)).toMatch(/must be earlier/);
    const prepOff = jobs.map((j) => (j.key === 'preparing' ? { ...j, enabled: false } : j));
    expect(jobTimeProblem('out_for_delivery', '06:30', true, prepOff)).toBeNull();
    expect(jobTimeProblem('preparing', '11:00', false, jobs)).toBeNull();
  });
});
