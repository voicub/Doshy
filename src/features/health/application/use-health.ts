'use client';
import { useEffect, useMemo } from 'react';
import { useNow } from '@/core/hooks/use-now';
import { discoverHealth, peopleIn } from '@/features/health/domain/health-discovery.utils';
import { prefsOf, type PersonHealthPrefs } from '@/features/health/domain/health-settings.model';
import { statesAt } from '@/features/health/domain/health-replay.utils';
import { summarise, type HealthSummary } from '@/features/health/domain/health-summary.utils';
import type {
  HealthStates,
  MetricMatch,
  PersonHealth,
  PersonRef,
} from '@/features/health/domain/health.model';
import type { SeriesLoad } from '@/features/time-machine/application/history-series.service';
import { useStore } from '@/features/plans/application/plans.store';
import { usePresence } from '@/features/presence/application/presence.store';
import {
  colorOf,
  letterOf,
  prefsOf as presencePrefs,
} from '@/features/presence/domain/presence-settings.model';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { useHealthRegistry } from './health-registry.store';
import { useHealthSeries } from './use-health-series';
import { useHealthSettings } from './health.store';

const TICK_MS = 60_000;

export type HealthPerson = {
  health: PersonHealth;
  summary: HealthSummary;
  prefs: PersonHealthPrefs;
  /** The person's colour and letter from the People settings. */
  color: string;
  letter: string;
};

export type HealthView = {
  /** Everybody who did not opt out. */
  people: HealthPerson[];
  /** Those who opted out (so the panel can offer to bring them back); no values, just who. */
  optedOut: PersonRef[];
  unassigned: MetricMatch[];
  /** The instant shown: the replay cursor, else the clock (a minute tick). */
  now: number;
  past: boolean;
  registryFailed: boolean;
  /** The history of the last 30 days (one request), also what a past moment is rebuilt from. */
  series: SeriesLoad & { retry: () => void };
  /** A past moment is asked for and its history has not arrived. */
  loadingPast: boolean;
};

/**
 * Everybody's health from the Home Assistant states on screen (the past ones during a replay). Reads nothing but states, the registry (once) and the owner's choices; keeps no value.
 * `open` false returns nothing and loads nothing: this is meant to run only while the Health panel is on screen.
 */
export function useHealth(open = true): HealthView {
  const states = useStore((s) => s.states);
  const at = useTimeCursor((s) => s.at);
  const clock = useNow(TICK_MS, open && at === null);
  const settings = useHealthSettings();
  const presence = usePresence((s) => s.people);
  const registry = useHealthRegistry((s) => s.registry);
  const failed = useHealthRegistry((s) => s.failed);
  useEffect(() => {
    if (open) void useHealthRegistry.getState().load();
  }, [open]);
  const now = at ?? clock;

  const persons = useMemo(() => peopleIn(states), [states]);
  const found = useMemo(
    () =>
      open ? discoverHealth(states, registry ?? undefined, persons, settings.overrides) : null,
    [open, states, registry, persons, settings.overrides],
  );
  const matched = useMemo(
    () => (found ? found.people.filter((p) => prefsOf(settings, p.person.entity).show) : []),
    [found, settings],
  );
  const series = useHealthSeries(
    matched.map((p) => p),
    now,
    open,
    at !== null,
  );
  const past = at !== null;
  const effective = useMemo((): HealthStates => {
    if (!past) return states;
    const bundle = series.bundle?.series;
    return bundle
      ? statesAt(
          states,
          matched.flatMap((p) => Object.values(p.metrics).flatMap((m) => (m ? [m] : []))),
          bundle,
          at,
        )
      : {};
  }, [past, states, series.bundle, matched, at]);

  return useMemo((): HealthView => {
    if (!found)
      return {
        people: [],
        optedOut: [],
        unassigned: [],
        now,
        past,
        registryFailed: false,
        series,
        loadingPast: false,
      };
    const people: HealthPerson[] = [];
    const optedOut: PersonRef[] = [];
    for (const health of found.people) {
      const prefs = prefsOf(settings, health.person.entity);
      if (!prefs.show) {
        optedOut.push(health.person);
        continue;
      }
      const p = presencePrefs({ people: presence }, health.person.entity);
      people.push({
        health,
        summary: summarise(health, effective, prefs.goals, { now, system: settings.units }),
        prefs,
        color: colorOf(health.person.entity, p),
        letter: letterOf(health.person.name, p),
      });
    }
    const loadingPast = past && series.status !== 'ready' && series.status !== 'error';
    return {
      people,
      optedOut,
      unassigned: found.unassigned,
      now,
      past,
      registryFailed: failed,
      series,
      loadingPast,
    };
  }, [found, effective, settings, presence, now, past, failed, series]);
}
