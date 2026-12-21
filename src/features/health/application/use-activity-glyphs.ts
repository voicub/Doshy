'use client';
import { useMemo, useRef } from 'react';
import { useVp } from '@/core/hooks/use-vp';
import { discoverHealth, peopleIn } from '@/features/health/domain/health-discovery.utils';
import { valuesHidden } from '@/features/health/domain/health-privacy.utils';
import { activityWord } from '@/features/health/domain/health-summary.utils';
import type { ActivityWord } from '@/features/health/domain/health-metrics.constants';
import { useStore } from '@/features/plans/application/plans.store';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { useHealthSettings } from './health.store';

const NONE: Record<string, ActivityWord> = {};

/**
 * What each person's phone says they are doing (walking, running, cycling, in a vehicle, still), by person entity, for the marker glyph and the Who is where list.
 * Off while health values are hidden (the owner's switch, or a kiosk by default): an activity is a reading too.
 * It looks only for the `activity` sensor (cheap, by name through the phone's tracker), only while the owner has the glyph on and the person did not opt out, and says nothing
 * during a replay (that sensor is not part of the replayed states, so it would show the present on a past picture). The same object comes back while nothing changed.
 */
export function useActivityGlyphs(): Record<string, ActivityWord> {
  const { kiosk } = useVp();
  const hideValues = useHealthSettings((s) => s.hideValues);
  const on = useHealthSettings((s) => s.activityGlyphs) && !valuesHidden({ hideValues }, { kiosk });
  const people = useHealthSettings((s) => s.people);
  const overrides = useHealthSettings((s) => s.overrides);
  const states = useStore((s) => s.states);
  const past = useTimeCursor((s) => s.at !== null);
  const shown = useRef<Record<string, ActivityWord>>(NONE);
  return useMemo(() => {
    let next = NONE;
    if (on && !past) {
      const found = discoverHealth(states, undefined, peopleIn(states), overrides, ['activity']);
      const out: Record<string, ActivityWord> = {};
      for (const p of found.people) {
        const m = p.metrics.activity;
        const word = m ? activityWord(states[m.entity]?.state) : null;
        if (word && people[p.person.entity]?.show !== false) out[p.person.entity] = word;
      }
      next = out;
    }
    if (JSON.stringify(next) !== JSON.stringify(shown.current)) shown.current = next;
    return shown.current;
  }, [on, past, states, people, overrides]);
}
