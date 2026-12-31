'use client';
import { useEffect, useState } from 'react';
import { subscribeClock } from '@/core/utils/shared-clock.utils';

/** A value younger than this is not refreshed when the hook starts running (the mount: the initial state is fresh, so no second render). */
const FRESH_MS = 1000;

/** `Date.now()`, refreshed every `intervalMs` while `running` and the page is visible (the timer is off otherwise). One timer per period for the whole page (shared-clock.utils.ts); the value only changes on a tick, so it is safe in memo deps. */
export function useNow(intervalMs: number, running = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow((n) => (Date.now() - n > FRESH_MS ? Date.now() : n));
    return subscribeClock(intervalMs, () => setNow(Date.now()));
  }, [intervalMs, running]);
  return now;
}
