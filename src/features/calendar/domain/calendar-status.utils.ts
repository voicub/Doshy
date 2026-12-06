/** True when the panel has nothing to show because every source failed: the dashboard calendar, and Home Assistant (unreachable, or every calendar it was asked for failed). Pure. */
export function calendarAllFailed(s: {
  eventCount: number;
  localFailed: boolean;
  haKnown: boolean;
  failedCount: number;
}): boolean {
  return s.eventCount === 0 && s.localFailed && (!s.haKnown || s.failedCount > 0);
}
