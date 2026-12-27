'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import { useHomeId } from '@/features/homes/application/use-home-id';
import { useHouseEnergyKwh } from './live.store';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';
import { alignAt, minMaxAvg, sampleAt } from '@/features/live/domain/stats.utils';

const DAY_REFRESH_MS = 300_000;
type Day = { midnightKwh?: number; maxW?: number };

/** Energy used since local midnight and the 24 h power peak, from Home Assistant history (refreshed every 5 min). Both undefined when the history is unavailable. */
export function useHouseDay(): { todayKwh?: number; maxW?: number } {
  const energy = useHouseEnergyKwh();
  const [day, setDay] = useState<Day>({});
  const home = useHomeId();
  useEffect(() => {
    setDay({}); // another home's midnight reading and peak are not this home's
    const ctl = new AbortController();
    const load = async () => {
      try {
        const r = await getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository).fetchHistory(
          ['sensor.house_power_energy', 'sensor.house_power_power'],
          24,
          { points: 288, signal: ctl.signal },
        );
        const e = r.series['sensor.house_power_energy'];
        const p = r.series['sensor.house_power_power'];
        const midnight = new Date().setHours(0, 0, 0, 0);
        const at =
          e?.kind === 'num'
            ? (sampleAt(e, midnight) ?? alignAt([e], e.t.find((t) => t >= midnight) ?? midnight)[0])
            : undefined;
        setDay({ midnightKwh: at, maxW: p?.kind === 'num' ? minMaxAvg(p.v)?.max : undefined });
      } catch {
        /* optional: the bar simply omits today's kWh and the peak */
      }
    };
    const stop = startPolling(load, DAY_REFRESH_MS);
    return () => {
      ctl.abort();
      stop();
    };
  }, [home]);
  const todayKwh =
    energy !== undefined && day.midnightKwh !== undefined && energy >= day.midnightKwh
      ? energy - day.midnightKwh
      : undefined;
  return { todayKwh, maxW: day.maxW };
}
