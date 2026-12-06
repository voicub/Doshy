import { useCallback } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { haStatusOf, type HaStatus } from './ha-status.utils';

/** loading / error / retry of the Home Assistant states poll, for panels that read `states` (see `haStatusOf`). */
export function useHaStatus(): HaStatus & { retry: () => void } {
  const count = useStore((s) => Object.keys(s.states).length);
  const haError = useStore((s) => s.haError);
  const retry = useCallback(() => void useStore.getState().refreshStates(), []);
  return { ...haStatusOf(count, haError), retry };
}
