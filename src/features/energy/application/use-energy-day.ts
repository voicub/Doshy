// Today's energy totals (solar made, grid imported / exported, cost with a fixed price) from the kWh counters of the energy sources.
// Fetched from Home Assistant's history only while `enabled` (the Energy panel is open), then every 5 minutes.
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';
import { useStore } from '@/features/plans/application/plans.store';
import {
  energyDayOf,
  hoursSinceMidnight,
  type EnergyDay,
} from '@/features/energy/domain/energy-day.utils';
import type { EnergySources } from '@/features/energy/domain/energy.utils';
import { useEnergySources } from './use-energy';

const REFRESH_MS = 300_000;
/** One point every 5 minutes over a day. */
const POINTS = 288;

export type { EnergyDay } from '@/features/energy/domain/energy-day.utils';

/** `override`: the sources to read instead of the saved ones (the mobile energy card draws a guess while none are saved). */
export function useEnergyDay(enabled: boolean, override?: EnergySources): EnergyDay {
  const saved = useEnergySources();
  const s = override ?? saved;
  const [day, setDay] = useState<EnergyDay>({});
  const { solarKwh, importKwh, exportKwh, fixedPrice } = s;
  useEffect(() => {
    const ids = [solarKwh, importKwh, exportKwh].filter((x): x is string => !!x);
    if (!enabled || !ids.length) return;
    const history = getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository);
    const ctl = new AbortController();
    const load = async () => {
      try {
        const midnight = new Date().setHours(0, 0, 0, 0);
        const { series } = await history.fetchHistory(
          ids,
          hoursSinceMidnight(Date.now(), midnight),
          { points: POINTS, signal: ctl.signal },
        );
        setDay(
          energyDayOf(
            { solarKwh, importKwh, exportKwh, fixedPrice },
            series,
            useStore.getState().states,
            midnight,
          ),
        );
      } catch {
        /* optional: the card simply leaves today's totals out */
      }
    };
    void load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      ctl.abort();
      clearInterval(t);
    };
  }, [enabled, solarKwh, importKwh, exportKwh, fixedPrice]);
  return enabled ? day : {};
}
