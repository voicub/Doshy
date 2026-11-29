import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { RoutinePlan } from './routines-plan.utils';
import type { Suggestion } from './routines.utils';

/** One finished scan: the ideas Doshy could make, when they were found and what could not be checked, in words. */
export type Scan = { suggestions: Suggestion[]; scannedAt: number; notes: string[] };

/** One scan in the browser: read the history through the client, run the detector device by device and keep what Doshy could really make. */
export interface IRoutinesScanService {
  /** Looks for routines in the plan's devices. Throws with a plain sentence when the history cannot be read; aborts when `signal` does. */
  scan(
    plan: RoutinePlan,
    states: Record<string, HAState>,
    opts: { fresh: boolean; signal?: AbortSignal; now?: number },
  ): Promise<Scan>;
}
