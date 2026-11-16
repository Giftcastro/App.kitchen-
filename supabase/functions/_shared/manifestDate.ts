/** The delivery date whose ordering cutoff is 09:00 on the given day: two weekdays later. */
export function deliveryDateLockedOn(todayIso: string): string {
  const date = new Date(`${todayIso}T00:00:00Z`);
  let weekdaysLeft = 2;
  while (weekdaysLeft > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) weekdaysLeft--;
  }
  return date.toISOString().slice(0, 10);
}
