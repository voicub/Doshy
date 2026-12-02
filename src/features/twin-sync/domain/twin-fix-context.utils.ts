// The facts a fix needs besides the plan: the registry (to add a room for an area), today, and how many devices each area has (to size that room). Pure.
import { dayOf } from '@/features/maintenance/domain/maintenance-dates.utils';
import { candidates } from './twin-diff-coverage.utils';
import type { DiffInput } from './twin-diff.utils';
import type { FixContext } from './twin-fixes.utils';
import { buildContext } from './twin-index.utils';

export function fixContextOf(input: DiffInput): FixContext {
  const today = dayOf(input.now);
  const areaDevices: Record<string, number> = {};
  for (const c of candidates(buildContext({ ...input, today })))
    if (c.areaId) areaDevices[c.areaId] = (areaDevices[c.areaId] ?? 0) + 1;
  return { registry: input.registry, today, areaDevices };
}
