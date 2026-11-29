// The live energy figures computed from the picked sources and the states of the plan on screen.
import { useMemo, useRef } from 'react';
import { stabilize } from '@/features/live/domain/live.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { energyNow, type EnergyNow } from '@/features/energy/domain/energy.utils';
import { useEnergy } from './energy-sources.store';

export const useEnergySources = () => useEnergy((s) => s.sources);

/** The live energy figures. The object keeps its identity while no value changes, so scenes and cards re-render only on a real change. */
export function useEnergyNow(): EnergyNow {
  const sources = useEnergySources();
  const states = useStore((s) => s.states);
  const last = useRef<EnergyNow>(undefined);
  return useMemo(() => {
    last.current = stabilize(last.current, energyNow(sources, states));
    return last.current;
  }, [sources, states]);
}
