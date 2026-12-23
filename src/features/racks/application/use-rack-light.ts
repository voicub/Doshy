'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { lightStateOf, type LightReading } from '@/features/racks/domain/rack-light.utils';

/**
 * What a rack's light entity says, as a stable object: the selector returns the reading as text, so a poll that changes nothing about this light does not re-render, and a
 * change does (once). No entity (a strip set by style and colour only, or a guest link) reads as on.
 */
export function useRackLight(entity: string | undefined): LightReading {
  const key = useStore((s) => JSON.stringify(lightStateOf(entity, s.states)));
  return useMemo(() => JSON.parse(key) as LightReading, [key]);
}
