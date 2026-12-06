'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/sky/domain/sky.module';
import { issAt, issCouldBeUp } from '@/features/sky/domain/iss.utils';
import type { IssReading } from '@/features/sky/domain/iss-feed.utils';
import type { IIssClient } from '@/features/sky/domain/iss.http.repository.interface';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

const OFF: IssReading = { fix: null, prevFix: null, status: 'off' };
const POLL_MS = 10_000;
const client = getInjection<IIssClient>(SKY_TYPES.IssClient);

/** One bootstrap fix is needed to know the orbit. Thereafter only poll upstream near a possible pass, and never in a hidden tab or with the sky unmounted. A new `attempt` number reads again at once (the Try again button). */
export function useIss(
  enabled: boolean,
  place: { lat: number; lon: number },
  attempt = 0,
): IssReading {
  const [reading, setReading] = useState<IssReading>(OFF);
  const { lat, lon } = place;
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let latest = client.latest() ?? OFF;
    let inFlight = false;
    const tick = async () => {
      if (document.hidden || inFlight || stopped || latest.status === 'disabled') return;
      if (latest.fix) {
        const current = { ...latest.fix, ...issAt(latest.fix, latest.prevFix, new Date()) };
        if (!issCouldBeUp(current, lat, lon, 1)) return;
      }
      inFlight = true;
      const next = await client.read();
      inFlight = false;
      if (!stopped) {
        latest = next;
        setReading(next);
      }
    };
    setReading(latest.status === 'off' ? { ...OFF, status: 'loading' } : latest);
    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [enabled, lat, lon, attempt]);
  return enabled ? reading : OFF;
}
