'use client';
import { useMemo } from 'react';
import { mapPeople, whereWord, type MapPerson } from '@/features/map/domain/map-people.utils';
import { project, radiusPx } from '@/features/map/domain/map-view.utils';
import { colorOf, letterOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import { usePresence } from '@/features/presence/application/presence.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { MapCtx } from './map-view';
import { useMapUi } from '@/features/map/application/map.store';

/** Everybody the live states give a position (the dashboard already polls them), from the same colours and letters as the People sheet. */
export function usePeople(): MapPerson[] {
  const states = useStore((s) => s.states);
  return useMemo(() => mapPeople(states), [states]);
}

/** Each person with a position: a circle of how far off the position may be, and a marker with their letter. Tap to see who and where. */
export default function MapPersons({ pos, size }: MapCtx) {
  const people = usePeople();
  const prefs = usePresence((s) => s.people);
  const sel = useMapUi((s) => s.sel);
  const { select } = useMapUi((s) => s.actions);
  return (
    <div className="map-layer map-persons" aria-label="People">
      <svg className="map-layer" width={size.w} height={size.h} aria-hidden>
        {people.map((p) => {
          if (!p.at || !p.accuracy) return null;
          const c = project(pos, size, { lat: p.at.latitude, lon: p.at.longitude });
          return (
            <circle
              key={p.entityId}
              className="map-accuracy"
              cx={c.x}
              cy={c.y}
              r={radiusPx(p.accuracy, p.at.latitude, pos.zoom)}
              style={{
                ['--person' as string]: colorOf(p.entityId, prefsOf({ people: prefs }, p.entityId)),
              }}
            />
          );
        })}
      </svg>
      {people.map((p) => {
        if (!p.at) return null;
        const c = project(pos, size, { lat: p.at.latitude, lon: p.at.longitude });
        if (c.x < -40 || c.y < -40 || c.x > size.w + 40 || c.y > size.h + 40) return null;
        const pf = prefsOf({ people: prefs }, p.entityId);
        const isSel = sel?.kind === 'person' && sel.id === p.entityId;
        return (
          <button
            key={p.entityId}
            type="button"
            className={`map-person ${isSel ? 'sel' : ''}`}
            style={{ left: c.x, top: c.y, ['--person' as string]: colorOf(p.entityId, pf) }}
            aria-label={`${p.name}, ${whereWord(p.state)}`}
            aria-pressed={isSel}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => select({ kind: 'person', id: p.entityId })}
          >
            <span className="map-person-dot" aria-hidden>
              {letterOf(p.name, pf)}
            </span>
            <span className="map-person-name">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}
