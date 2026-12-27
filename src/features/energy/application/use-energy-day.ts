// Today's energy totals (solar made, grid imported / exported, cost with a fixed price) from the kWh counters of the energy sources.
// Fetched from Home Assistant's history only while `enabled` (the Energy panel is open), then every 5 minutes.
import { startPolling } from '@/core/utils/poll.utils';
import { useCallback, useEffect, useState } from 'react';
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
import { errorMessage } from '@/core/utils/guards.utils';
import { useEnergySources } from './use-energy';

const REFRESH_MS = 300_000;
/** One point every 5 minutes over a day. */
const POINTS = 288;

export type { EnergyDay } from '@/features/energy/domain/energy-day.utils';

export type EnergyDayState = {
  day: EnergyDay;
  /** The first read of today's totals is still on its way. */
  loading: boolean;
  /** The raw message of the last failed read (for a Details disclosure), or null. */
  error: string | null;
  retry: () => void;
};

/** `override`: the sources to read instead of the saved ones (the mobile energy card draws a guess while none are saved). */
export function useEnergyDay(enabled: boolean, override?: EnergySources): EnergyDay {
  return useEnergyDayState(enabled, override).day;
}

/** Same read as `useEnergyDay`, plus whether it is loading, why it failed and a way to run it again. */
export function useEnergyDayState(enabled: boolean, override?: EnergySources): EnergyDayState {
  const saved = useEnergySources();
  const s = override ?? saved;
  const [day, setDay] = useState<EnergyDay>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const { solarKwh, importKwh, exportKwh, fixedPrice } = s;
  useEffect(() => {
    const ids = [solarKwh, importKwh, exportKwh].filter((x): x is string => !!x);
    if (!enabled || !ids.length) return;
    const history = getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository);
    const ctl = new AbortController();
    let first = true;
    const load = async () => {
      if (first) setLoading(true);
      try {
        const midnight = new Date().setHours(0, 0, 0, 0);
        const { series } = await history.fetchHistory(
          ids,
          hoursSinceMidnight(Date.now(), midnight),
          { points: POINTS, signal: ctl.signal },
        );
        if (ctl.signal.aborted) return;
        setDay(
          energyDayOf(
            { solarKwh, importKwh, exportKwh, fixedPrice },
            series,
            useStore.getState().states,
            midnight,
          ),
        );
        setError(null);
      } catch (e) {
        if (!ctl.signal.aborted) setError(errorMessage(e));
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
        first = false;
      }
    };
    const stop = startPolling(load, REFRESH_MS);
    return () => {
      ctl.abort();
      stop();
    };
  }, [enabled, solarKwh, importKwh, exportKwh, fixedPrice, nonce]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return {
    day: enabled ? day : {},
    loading: enabled && loading,
    error: enabled ? error : null,
    retry,
  };
}
