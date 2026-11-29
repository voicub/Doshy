import { useMemo } from 'react';
import { useFitUi } from '@/features/measure/application/fit-ui.store';
import { useMeasureSettings } from '@/features/measure/application/measure-settings.store';
import {
  fitResultOf,
  surroundingsOf,
  tryingOf,
  type FitResult,
  type Trying,
} from '@/features/measure/domain/fit-result.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

/** What is being tried, from the chosen catalogue piece or the custom size. Null with nothing chosen. */
export function useTrying(): Trying | null {
  const piece = useFitUi((s) => s.piece);
  const custom = useFitUi((s) => s.custom);
  const cw = useFitUi((s) => s.cw);
  const cd = useFitUi((s) => s.cd);
  const opens = useFitUi((s) => s.opens);
  const leaf = useFitUi((s) => s.leaf);
  return useMemo(
    () => tryingOf({ piece, custom, cw, cd, opens, leaf }),
    [piece, custom, cw, cd, opens, leaf],
  );
}

/** The ghost where the pointer put it and what the check says about it. The plan layer and the bar both read it. */
export function useFitResult(plan: Plan): FitResult {
  const at = useFitUi((s) => s.at);
  const turned = useFitUi((s) => s.turned);
  const walkway = useMeasureSettings((s) => s.walkway);
  const trying = useTrying();
  const surroundings = useMemo(() => surroundingsOf(plan), [plan]);
  return useMemo(
    () => fitResultOf({ trying, at, turned, walkway, surroundings }),
    [trying, at, turned, walkway, surroundings],
  );
}
