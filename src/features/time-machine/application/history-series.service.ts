// The history data layer, the browser client (a window is cut to whole minutes: the start down, the end up, so a window never shrinks to nothing): ONE request for every entity asked, cached per (entities, window, points), identical in-flight requests shared.
// Overlay layers call `loadSeries` (a promise) or `useHistorySeries` (a hook); neither resolves the repository while rendering.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/time-machine/domain/time-machine.module';
import { abortable } from '@/features/time-machine/application/abortable.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { createRetainer } from '@/core/utils/retainer.utils';
import { timedOut } from '@/core/utils/request-timeout.utils';
import {
  DEFAULT_SERIES_POINTS,
  MAX_SERIES_ENTITIES,
  type SeriesBundle,
  type SeriesRequest,
} from '@/features/time-machine/domain/series.model';
import type { ISeriesRepository } from '@/features/time-machine/domain/series.repository.interface';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

const TTL_MS = 60_000;
const MAX_ENTRIES = 24;
const MINUTE = 60_000;

type Entry = { at: number; value: Promise<SeriesBundle> };
const cache = new Map<string, Entry>();

const repo = () => getInjection<ISeriesRepository>(TIME_MACHINE_TYPES.SeriesRepository);

/** The cache key: ids sorted, window cut to whole minutes (a window that ends "now" would never repeat otherwise). */
export function seriesKey(req: SeriesRequest): string {
  const ids = [...new Set(req.entities)].sort().join(',');
  return `${ids}|${Math.floor(req.from / MINUTE)}|${Math.ceil(req.to / MINUTE)}|${req.points ?? DEFAULT_SERIES_POINTS}`;
}

/**
 * Series for `req.entities` over [from, to] in one request (at most `MAX_SERIES_ENTITIES`; more are split into several requests). Cached 60 s.
 * The signal only cancels this caller's wait, not a request another caller shares.
 */
export async function loadSeries(req: SeriesRequest, signal?: AbortSignal): Promise<SeriesBundle> {
  const ids = [...new Set(req.entities)];
  if (ids.length > MAX_SERIES_ENTITIES) {
    const parts: Promise<SeriesBundle>[] = [];
    for (let i = 0; i < ids.length; i += MAX_SERIES_ENTITIES)
      parts.push(loadSeries({ ...req, entities: ids.slice(i, i + MAX_SERIES_ENTITIES) }, signal));
    const all = await Promise.all(parts);
    return {
      from: all[0].from,
      to: all[0].to,
      series: Object.assign({}, ...all.map((b) => b.series)),
    };
  }
  const key = seriesKey(req);
  const now = Date.now();
  let hit = cache.get(key);
  if (!hit || now - hit.at > TTL_MS) {
    const value = repo().load({
      ...req,
      entities: ids,
      from: Math.floor(req.from / MINUTE) * MINUTE,
      to: Math.ceil(req.to / MINUTE) * MINUTE,
    });
    hit = { at: now, value };
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(key, hit);
    const mine = hit;
    value.catch(() => {
      if (cache.get(key) === mine) cache.delete(key); // a failure is never kept
    });
  }
  return abortable(hit.value, signal);
}

/** Forget every cached answer (tests, a home switch). */
export const clearSeriesCache = (): void => cache.clear();

/** The cache lives while a hook that reads it is mounted (a panel is open): the last one to unmount forgets every answer. */
export const retainSeriesCache = createRetainer(() => undefined, clearSeriesCache);

const IDLE = { status: 'idle', bundle: null, error: null } as const;

export type SeriesLoad =
  | { status: 'idle' | 'loading'; bundle: null; error: null }
  | { status: 'ready'; bundle: SeriesBundle; error: null }
  | { status: 'error'; bundle: null; error: string };

/**
 * `loadSeries` as a hook. Pass `entities` as a stable list (memoise it); `from` and `to` in ms. `enabled: false` loads nothing (idle).
 * Re-asks when the entity list, the window (to the minute) or `points` change; a request made obsolete is dropped. `retry` asks again after a failure.
 */
export function useHistorySeries(
  entities: readonly string[],
  from: number,
  to: number,
  opts: { points?: number; enabled?: boolean } = {},
): SeriesLoad & { retry: () => void } {
  const { points, enabled = true } = opts;
  useEffect(() => retainSeriesCache(), []);
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const key = useMemo(
    () => seriesKey({ entities, from, to, points }),
    [entities, from, to, points],
  );
  const [state, setState] = useState<{ key: string; load: SeriesLoad }>({
    key: '',
    load: IDLE,
  });
  useEffect(() => {
    if (!enabled || !entities.length) return;
    const ctl = new AbortController();
    setState((c) => (c.load.status === 'error' ? { key: '', load: IDLE } : c)); // Try again shows the skeleton while it asks
    loadSeries({ entities, from, to, points }, ctl.signal)
      .then((bundle) => setState({ key, load: { status: 'ready', bundle, error: null } }))
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        const error = timedOut(e) ? 'the dashboard server did not answer' : errorMessage(e);
        setState({ key, load: { status: 'error', bundle: null, error } });
      });
    return () => ctl.abort();
    // `key` stands for entities, window and points
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, nonce]);
  if (!enabled || !entities.length) return { status: 'idle', bundle: null, error: null, retry };
  return state.key === key
    ? { ...state.load, retry }
    : { status: 'loading', bundle: null, error: null, retry };
}
