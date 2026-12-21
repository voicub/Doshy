'use client';
import { useMemo } from 'react';
import { isUsable } from '@/features/health/domain/health-entity.utils';
import { trendEntities } from '@/features/health/domain/health-person-trends.utils';
import type { PersonHealth } from '@/features/health/domain/health.model';
import { useStore } from '@/features/plans/application/plans.store';
import {
  useHistorySeries,
  type SeriesLoad,
} from '@/features/time-machine/application/history-series.service';

const DAY = 86_400_000;
const WINDOW_DAYS = 30;
const POINTS = 720; // 30 days in hourly buckets: one request serves the day lines and the 7 and 30 day trends
const ROUND_MS = 5 * 60_000; // the window end moves in steps, so a minute tick does not ask again

/**
 * The history of everybody on screen, in ONE request over the last 30 days (ending at the replay cursor while a past moment is shown). Live: only the entities of the trend metrics that
 * have a reading. In a replay: every matched entity, because the summary of that moment is rebuilt from the series (`health-replay.utils.ts`). Nothing is asked while the panel is
 * closed (`enabled` false). The answer is cached by the history layer for a minute and never kept by Doshy.
 */
export function useHealthSeries(
  people: readonly PersonHealth[],
  now: number,
  enabled: boolean,
  past: boolean,
): SeriesLoad & { retry: () => void } {
  const states = useStore((s) => s.states);
  // a reading changing must not ask again: the list is compared as text
  const joined = (
    past
      ? people.flatMap((p) => Object.values(p.metrics).flatMap((m) => (m ? [m.entity] : [])))
      : trendEntities(people, (e) => isUsable(states[e]))
  )
    .sort()
    .join(',');
  const entities = useMemo(() => (joined ? [...new Set(joined.split(','))] : []), [joined]);
  const to = Math.ceil(now / ROUND_MS) * ROUND_MS;
  return useHistorySeries(entities, to - WINDOW_DAYS * DAY, to, { points: POINTS, enabled });
}
