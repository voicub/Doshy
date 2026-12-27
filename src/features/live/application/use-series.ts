'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import type { Line } from '@/core/utils/trend-line.model';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

const REFRESH_MS = 300_000;
const POINTS = 60;

/** Numeric history of the given entities over the last `hours` (time-weighted, ~60 points). Entities without numeric history are absent. Refreshes every 5 min. */
export function useSeries(entities: string[], hours: number): Record<string, Line> {
  const [out, setOut] = useState<Record<string, Line>>({});
  const key = entities.join(',');
  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const load = async () => {
      try {
        const r = await getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository).fetchHistory(
          key.split(','),
          hours,
          { points: POINTS, signal: ctl.signal },
        );
        const next: Record<string, Line> = {};
        for (const [id, s] of Object.entries(r.series))
          if (s.kind === 'num' && s.v.length > 1) next[id] = { t: s.t, v: s.v };
        setOut(next);
      } catch {
        /* history is optional: the panel simply shows no trend */
      }
    };
    const stop = startPolling(load, REFRESH_MS);
    return () => {
      ctl.abort();
      stop();
    };
  }, [key, hours]);
  return out;
}
