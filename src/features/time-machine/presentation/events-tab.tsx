'use client';
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import Segmented from '@/core/components/ui/segmented';
import { useStore } from '@/features/plans/application/plans.store';
import EmptyState from '@/core/components/ui/empty-state';
import Skeleton from '@/core/components/ui/skeleton';
import ErrorState from '@/core/components/ui/error-state';
import { plainError } from '@/core/utils/plain-error.utils';
import { useReplay } from '@/features/replay/application/replay.store';
import { fmtIsoMinute } from '@/features/replay/domain/timeline.utils';
import { useEventsUi } from '@/features/time-machine/application/events-ui.store';
import { useEntityInfo, useEventFeed } from '@/features/time-machine/application/use-event-feed';
import {
  EVENT_HOURS,
  type EventHours,
  type EventScope,
} from '@/features/time-machine/domain/event-scope.utils';
import {
  EVENT_FILTERS,
  filterEvents,
  filterOf,
  lanes as makeLanes,
  type TwinEvent,
} from '@/features/time-machine/domain/events.utils';
import EventSwimlanes from './event-swimlanes';
import './event-timeline.css';

const HOURS_LABEL: Record<string, string> = { '24': '24 hours', '168': '7 days', '720': '30 days' };
const scopeValue = (s: EventScope) =>
  s.kind === 'room' ? `room:${s.roomId}` : s.kind === 'entity' ? `entity:${s.entity}` : 'house';

function parseScope(v: string): EventScope {
  if (v.startsWith('room:')) return { kind: 'room', roomId: v.slice(5) };
  if (v.startsWith('entity:')) return { kind: 'entity', entity: v.slice(7) };
  return { kind: 'house' };
}

function EventRow({ ev, onJump }: { ev: TwinEvent; onJump: (t: number) => void }) {
  return (
    <li>
      <button
        type="button"
        className="ev-row"
        data-g={filterOf(ev.kind)}
        onClick={() => onJump(ev.t)}
      >
        <time className="ev-when">{fmtIsoMinute(ev.t).slice(5)}</time>
        <span className="ev-text">
          {ev.text}
          {ev.by && <small>by {ev.by}</small>}
        </span>
      </button>
    </li>
  );
}

/**
 * What happened in a room, a device or the whole house: doors, motion, appliances, heating, from Home Assistant's own logbook (read only, nothing is copied into Doshy).
 * The Events tab of the Layers sheet. Tap an event or a lane and the time bar replays that moment (`onJumped` runs once it has).
 */
export default function EventsTab({ onJumped }: { onJumped?: () => void }) {
  const { scope, hours, filters, setScope, setHours, toggleFilter } = useEventsUi();
  const rooms = useStore(useShallow((s) => s.plan.rooms.filter((r) => !r.parent)));
  const info = useEntityInfo();
  const feed = useEventFeed(scope, hours, true);
  const jumpTo = useReplay((s) => s.jumpTo);
  const go = (t: number) =>
    void jumpTo(t).then((ok) => {
      if (ok) onJumped?.();
    }); // the time bar opened: a compact screen has room for it only when this sheet steps aside
  const shown = useMemo(() => filterEvents(feed.events, filters), [feed.events, filters]);
  const lanes = useMemo(() => makeLanes(shown, info), [shown, info]);
  const newestFirst = useMemo(() => [...shown].reverse().slice(0, 200), [shown]);
  const scopeName = scope.kind === 'entity' ? (info(scope.entity)?.name ?? scope.entity) : null;
  return (
    <div className="ev-tab">
      <div className="ev-controls">
        <select
          className="ev-select"
          aria-label="Which room or device"
          value={scopeValue(scope)}
          onChange={(e) => setScope(parseScope(e.target.value))}
        >
          <option value="house">Whole house</option>
          {rooms.map((r) => (
            <option key={r.id} value={`room:${r.id}`}>
              {r.name}
            </option>
          ))}
          {scope.kind === 'entity' && <option value={scopeValue(scope)}>{scopeName}</option>}
        </select>
        <Segmented
          label="How far back"
          value={String(hours)}
          options={EVENT_HOURS.map(String)}
          onChange={(h) => setHours(Number(h) as EventHours)}
          format={(h) => HOURS_LABEL[h]}
        />
      </div>
      <div className="ev-chips" role="group" aria-label="Kinds of events">
        {EVENT_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="eb-chip ev-chip"
            data-g={f.id}
            aria-pressed={filters.includes(f.id)}
            onClick={() => toggleFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {feed.status === 'loading' && <Skeleton label="Loading events" lines={5} />}
      {feed.status === 'error' && (
        <ErrorState
          title="Could not load the events"
          text={plainError(feed.error, 'Doshy could not read the events.')}
          still="The house and the rest of the panels keep working."
          onRetry={feed.retry}
          details={feed.error ?? undefined}
        />
      )}
      {feed.status === 'idle' && (
        <EmptyState
          title="No events to show yet"
          text="No doors, lights or sensors of this room are linked to Home Assistant yet. Link them in Link mode."
        />
      )}
      {feed.status === 'ready' && !shown.length && (
        <EmptyState
          title="Nothing happened"
          text="Nothing happened in this time, or Home Assistant no longer keeps it. Try a longer span."
        />
      )}
      {feed.status === 'ready' && shown.length > 0 && (
        <>
          <EventSwimlanes
            lanes={lanes}
            from={feed.from}
            to={feed.to}
            onJump={go}
            onPick={(entity) => setScope({ kind: 'entity', entity })}
          />
          <ol className="ev-list">
            {newestFirst.map((ev, i) => (
              <EventRow key={`${ev.t}-${ev.entity}-${i}`} ev={ev} onJump={go} />
            ))}
          </ol>
          <p className="ev-foot">
            {shown.length} events. Tap one to see the house at that moment.
            {feed.truncated && ' Only the newest are shown.'}
          </p>
        </>
      )}
    </div>
  );
}
