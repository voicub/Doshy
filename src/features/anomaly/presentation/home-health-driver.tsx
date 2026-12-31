'use client';
import { useEffect } from 'react';
import { useQuality } from '@/core/lib/quality.store';
import { destroyAnomaly, startAnomalyWatch } from '@/features/anomaly/application/anomaly.store';

/** Keeps Home health up to date in the background (no watch in Eco). Leaving the Live view releases the findings. Renders nothing. */
export function HomeHealthDriver() {
  const eco = useQuality((s) => s.tier === 'eco');
  useEffect(() => {
    return eco ? undefined : startAnomalyWatch();
  }, [eco]);
  useEffect(() => destroyAnomaly, []);
  return null;
}
