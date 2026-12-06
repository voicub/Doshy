/** Where the Home Assistant states poll stands, for a panel that lists devices: waiting for the first answer, failed with nothing to show, or fine (possibly stale). Pure. */
export type HaStatus = { loading: boolean; error: string | null };

export function haStatusOf(count: number, haError: string | null): HaStatus {
  if (count > 0) return { loading: false, error: null }; // the last known states are still worth showing
  if (haError) return { loading: false, error: haError };
  return { loading: true, error: null };
}
