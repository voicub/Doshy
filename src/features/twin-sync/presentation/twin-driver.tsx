'use client';
import { useEffect } from 'react';
import { useQuality } from '@/core/lib/quality.store';
import { destroyTwin, startTwinWatch } from '@/features/twin-sync/application/twin.store';

/** Keeps the twin health up to date while the Live view is on screen (no timer in Eco: it compares after plan edits and when the panel asks). Renders nothing. */
export function TwinDriver() {
  const eco = useQuality((s) => s.tier === 'eco');
  useEffect(() => startTwinWatch(eco), [eco]);
  useEffect(() => destroyTwin, []); // leaving the Live view releases the registries and the report
  return null;
}
