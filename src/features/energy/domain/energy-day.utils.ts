// Today's energy totals from the history of the kWh counters. Pure: the history comes from the live feature's repository, the states from the plan store.
import { kwhSince, type EnergySources, type EState } from './energy.utils';
import { HOUR, type Series } from '@/features/live/domain/stats.utils';

export type EnergyDay = {
  solarKwh?: number;
  importKwh?: number;
  exportKwh?: number;
  cost?: number;
};

/** The history route takes whole hours back from now (at most a week); one more than the hours since midnight covers the value at midnight. */
export function hoursSinceMidnight(now: number, midnight: number): number {
  return Math.min(168, Math.max(1, Math.ceil((now - midnight) / HOUR) + 1));
}

/** kWh made, bought and sold since `midnight`, and the cost of what was bought at the fixed price (no cost without one). A counter that has no numeric history is left out. */
export function energyDayOf(
  sources: Pick<EnergySources, 'solarKwh' | 'importKwh' | 'exportKwh' | 'fixedPrice'>,
  series: Record<string, Series>,
  states: Record<string, EState | undefined>,
  midnight: number,
): EnergyDay {
  const today = (id?: string) => {
    const ser = id ? series[id] : undefined;
    if (!id || ser?.kind !== 'num') return undefined;
    return kwhSince(
      ser,
      midnight,
      states[id]?.attributes?.unit_of_measurement,
      Number(states[id]?.state),
    );
  };
  const imported = today(sources.importKwh);
  return {
    solarKwh: today(sources.solarKwh),
    importKwh: imported,
    exportKwh: today(sources.exportKwh),
    cost:
      sources.fixedPrice !== undefined && imported !== undefined
        ? imported * sources.fixedPrice
        : undefined,
  };
}
