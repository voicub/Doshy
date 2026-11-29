'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HISTORY_POINTS,
  RANGES,
  attrsFor,
  createHistoryCache,
  shapeHistory,
  type History,
  type RangeId,
} from '@/features/mobile/domain/mobile-history-data.utils';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

/** One cache for every chart on the page: two cards asking for the same sensors share one request, and none asks again within a minute. */
const cache = createHistoryCache(async (ids, range, signal) =>
  shapeHistory(
    ids,
    await getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository).fetchHistory(
      ids,
      RANGES[range].hours,
      {
        points: HISTORY_POINTS,
        attrs: attrsFor(ids),
        signal,
      },
    ),
  ),
);

export type HistoryState = {
  /** the last answer for these sensors and range, even while a newer one loads */
  history: History | undefined;
  status: 'loading' | 'ready' | 'error';
  error: string;
  reload: () => void;
};

/**
 * Home Assistant's history of `ids` over `range`, drawn-ready. Reads again by the range's own rhythm (a minute for the last hour, half an hour for a month) while
 * the page is visible, never faster. `enabled` false does nothing (a card that is not on screen). A failure keeps the last good picture and says why.
 */
export function useHistorySeries(
  ids: readonly string[],
  range: RangeId,
  enabled = true,
): HistoryState {
  const key = ids.join(',');
  const [got, setGot] = useState<{ key: string; history?: History; error: string }>({
    key,
    error: '',
  });
  const [nonce, setNonce] = useState(0);
  const force = useRef(false);
  const reload = useCallback(() => {
    force.current = true;
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !key) return;
    const list = key.split(',');
    const ctl = new AbortController();
    const load = async () => {
      const forced = force.current;
      force.current = false;
      try {
        const history = await cache.get(list, range, { signal: ctl.signal, force: forced });
        setGot({ key: `${key}|${range}`, history, error: '' });
      } catch (e) {
        if (ctl.signal.aborted) return;
        setGot((g) => ({
          key: `${key}|${range}`,
          history: g.key === `${key}|${range}` ? g.history : undefined,
          error: e instanceof Error ? e.message : 'History is not available',
        }));
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, RANGES[range].refreshMs);
    const wake = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      ctl.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [key, range, enabled, nonce]);

  const mine = got.key === `${key}|${range}`;
  const history = (mine ? got.history : undefined) ?? (key ? cache.peek(ids, range) : undefined);
  const error = mine ? got.error : '';
  return {
    history,
    status: error && !history ? 'error' : history ? 'ready' : 'loading',
    error,
    reload,
  };
}
