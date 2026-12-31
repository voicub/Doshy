'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useState } from 'react';
import type { Change } from '@/features/mobile/domain/mobile-presence.utils';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

/** The window the timeline and the feed show. */
export const PRESENCE_HOURS = 24;
const MAX_PEOPLE = 12;
/** Never asked again within a minute (the same answer is shared by every card that wants it); a visible card looks again every five. */
const FRESH_MS = 60_000;
const REFRESH_MS = 300_000;

type Entry = { at: number; pending: Promise<Record<string, Change[]>> };
const cache = new Map<string, Entry>();

/** One request per set of people, shared and kept for a minute. A failure is forgotten at once so the next look asks again. */
function load(ids: string[]): Promise<Record<string, Change[]>> {
  const key = ids.join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.pending;
  // shared by every card that asks, so it carries no signal of its own: a card that leaves just ignores the answer
  const pending = getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository)
    .fetchHistory(ids, PRESENCE_HOURS)
    .then((res) => {
      const out: Record<string, Change[]> = {};
      for (const id of ids) {
        const s = res.series[id];
        out[id] = s?.kind === 'state' ? s.changes : [];
      }
      return out;
    });
  for (const [k, e] of cache) if (Date.now() - e.at >= FRESH_MS) cache.delete(k); // an answer older than a minute is never used again: the cache holds the live ones only
  cache.set(key, { at: Date.now(), pending });
  pending.catch(() => cache.delete(key));
  return pending;
}

export type PresenceHistory = {
  changes: Record<string, Change[]>;
  status: 'loading' | 'ready' | 'error';
};

/** Each person's state changes over the last 24 hours (read-only, from Home Assistant's history). `enabled` false asks for nothing. */
export function usePresenceHistory(ids: readonly string[], enabled: boolean): PresenceHistory {
  const key = ids.slice(0, MAX_PEOPLE).join(',');
  const [got, setGot] = useState<{ key: string; changes: Record<string, Change[]> } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !key) return;
    const ctl = new AbortController();
    const run = () =>
      load(key.split(',')).then(
        (changes) => {
          if (ctl.signal.aborted) return;
          setGot({ key, changes });
          setFailed(null);
        },
        () => {
          if (!ctl.signal.aborted) setFailed(key);
        },
      );
    const stop = startPolling(run, REFRESH_MS);
    return () => {
      ctl.abort();
      stop();
    };
  }, [key, enabled]);
  const mine = got?.key === key ? got.changes : undefined;
  return { changes: mine ?? {}, status: mine ? 'ready' : failed === key ? 'error' : 'loading' };
}
