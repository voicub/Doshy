// The event feed of a scope as a hook: logbook lines for its entities over the chosen span, as events with names and meanings. One request, cached by the service.
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { errorMessage } from '@/core/utils/guards.utils';
import { timedOut } from '@/core/utils/request-timeout.utils';
import type { LogEntry } from '@/features/time-machine/domain/events.model';
import {
  scopeEntities,
  type EventHours,
  type EventScope,
} from '@/features/time-machine/domain/event-scope.utils';
import {
  toEvents,
  type EntityInfo,
  type TwinEvent,
} from '@/features/time-machine/domain/events.utils';
import { loadEvents, retainEventsCache } from './events.service';

const HOUR = 3_600_000;

export type EventFeed = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  events: TwinEvent[];
  /** More lines existed than the server sends: the newest are shown. */
  truncated: boolean;
  error: string | null;
  /** The window that was asked (ms); 0 until the first answer. */
  from: number;
  to: number;
  /** Ask again (after an error). */
  retry: () => void;
};

const IDLE: EventFeed = {
  status: 'idle',
  events: [],
  truncated: false,
  error: null,
  from: 0,
  to: 0,
  retry: () => undefined,
};

/** The name and device class of an entity from the live states (a replay keeps both). */
export function useEntityInfo(): (entity: string) => EntityInfo | undefined {
  const states = useStore((s) => s.states);
  return useMemo(
    () => (entity) => {
      const a: Record<string, unknown> | undefined = states[entity]?.attributes;
      if (!a) return undefined;
      return {
        name: typeof a.friendly_name === 'string' ? a.friendly_name : entity,
        deviceClass: typeof a.device_class === 'string' ? a.device_class : undefined,
      };
    },
    [states],
  );
}

type Loaded = {
  key: string;
  entries: LogEntry[];
  truncated: boolean;
  error: string | null;
  from: number;
  to: number;
};

/** Events of `scope` in the last `hours`. `enabled: false` loads nothing. */
export function useEventFeed(scope: EventScope, hours: EventHours, enabled: boolean): EventFeed {
  const plan = useStore((s) => s.plan);
  const entityArea = useAreas((s) => s.entityArea);
  const info = useEntityInfo();
  const entities = useMemo(() => scopeEntities(plan, scope, entityArea), [plan, scope, entityArea]);
  const [tries, setTries] = useState(0);
  const key = `${entities.join(',')}|${hours}|${tries}`; // a retry is a new key: the answer is asked again
  const retry = () => setTries((n) => n + 1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => retainEventsCache(), []);
  useEffect(() => {
    if (!enabled || !entities.length) return;
    const ctl = new AbortController();
    const to = Date.now();
    const from = to - hours * HOUR;
    loadEvents({ entities, from, to }, ctl.signal)
      .then((w) =>
        setLoaded({ key, entries: w.entries, truncated: w.truncated, error: null, from, to }),
      )
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        const error = timedOut(e) ? 'the dashboard server did not answer' : errorMessage(e);
        setLoaded({ key, entries: [], truncated: false, error, from, to });
      });
    return () => ctl.abort();
    // `key` stands for the entities and the span
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  const mine = loaded?.key === key ? loaded : null;
  const events = useMemo(
    () => (mine && !mine.error ? toEvents(mine.entries, info) : []),
    [mine, info],
  );
  if (!enabled || !entities.length) return IDLE;
  if (!mine) return { ...IDLE, status: 'loading' };
  return {
    status: mine.error ? 'error' : 'ready',
    events,
    truncated: mine.truncated,
    error: mine.error,
    from: mine.from,
    to: mine.to,
    retry,
  };
}
