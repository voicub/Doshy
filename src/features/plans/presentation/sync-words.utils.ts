// Pure: the words the plan sync notices use to compare two copies of a plan.
import type { PlanPreview } from '@/core/services/sync-status.store';

/** "6 Dec, 14:05", or "time unknown". */
export const whenText = (ms: number | null): string =>
  ms
    ? new Date(ms).toLocaleString([], {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'time unknown';

/** "12 items, 8 walls, 5 rooms". */
export const contentsText = (p: PlanPreview): string =>
  `${p.items} items, ${p.walls} walls, ${p.rooms} rooms`;
