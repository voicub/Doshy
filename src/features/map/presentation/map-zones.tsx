'use client';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useVp } from '@/core/hooks/use-vp';
import { clampRadius } from '@/features/map/domain/map-zone-edit.utils';
import type { ZoneRow } from '@/features/map/domain/map-zones.utils';
import { distanceM, project, radiusPx } from '@/features/map/domain/map-view.utils';
import type { MapCtx } from './map-view';
import { useMapUi, type ZoneWork } from '@/features/map/application/map.store';

const DOT_PX = 7;
const HANDLE_MIN_PX = 26; // the resize handle sits on the circle's edge, but never closer than this to the centre grip
const HANDLE_MIN_TOUCH_PX = 48; // two 44 px grips side by side
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** The zone to draw: the saved row, or the editor's working copy of it while it is being changed (so a drag shows at once). */
function shown(z: ZoneRow, work: ZoneWork | null): ZoneRow {
  return work?.entityId === z.entityId ? { ...z, ...work.fields } : z;
}

const kindOf = (z: ZoneRow) =>
  z.entityId === 'zone.home' ? 'home' : z.editable ? 'mine' : 'fixed';

/** Every zone as a circle of its true radius in metres, with a ring you can tap; the selected, editable one gets a grip to move it by and a handle on its edge to resize it. */
export default function MapZones({ pos, size, geoAt }: MapCtx) {
  const zones = useMapUi((s) => s.zones);
  const work = useMapUi((s) => s.work);
  const sel = useMapUi((s) => s.sel);
  const { patchZone, select } = useMapUi((s) => s.actions);
  const vp = useVp();
  const touch = vp.vp !== 'regular' || vp.coarse;
  const draft = work && work.entityId === null ? work.fields : null;

  const grab = (e: PointerEvent<SVGElement>) => {
    e.stopPropagation(); // the map must not pan while a zone is being dragged
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const drop = (e: PointerEvent<SVGElement>) => e.currentTarget.releasePointerCapture(e.pointerId);
  const dragging = (e: PointerEvent<SVGElement>) => e.currentTarget.hasPointerCapture(e.pointerId);

  const draw = (z: ZoneRow, isDraft: boolean) => {
    const id = isDraft ? 'new' : z.entityId;
    const c = project(pos, size, { lat: z.latitude, lon: z.longitude });
    const r = radiusPx(z.radius, z.latitude, pos.zoom);
    if (c.x + r < -40 || c.y + r < -40 || c.x - r > size.w + 40 || c.y - r > size.h + 40)
      return null;
    const isSel = sel?.kind === 'zone' && sel.id === id;
    const base = isDraft ? undefined : zones.find((x) => x.entityId === z.entityId);
    const editing = isSel && (isDraft || z.editable);
    const open = () => select({ kind: 'zone', id });
    const onKey = (e: KeyboardEvent<SVGElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    };
    const handleAt = Math.max(r, touch ? HANDLE_MIN_TOUCH_PX : HANDLE_MIN_PX);
    const centre = { lat: z.latitude, lon: z.longitude };
    return (
      <g
        key={id}
        className={`map-zone ${isDraft ? 'mine' : kindOf(z)} ${isSel ? 'sel' : ''} ${z.passive ? 'passive' : ''}`}
      >
        <circle className="map-zone-area" cx={c.x} cy={c.y} r={r} />
        {!isDraft && (
          <circle
            className="map-zone-ring"
            cx={c.x}
            cy={c.y}
            r={Math.max(r, DOT_PX)}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open}
          />
        )}
        <circle className="map-zone-dot" cx={c.x} cy={c.y} r={DOT_PX} />
        {!editing && (
          <circle
            className="map-zone-hit"
            cx={c.x}
            cy={c.y}
            tabIndex={0}
            role="button"
            aria-label={`Zone ${z.name || 'new'}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={open}
            onKeyDown={onKey}
          />
        )}
        {(r >= 14 || isSel) && z.name && (
          <text
            className="map-zone-name"
            x={c.x}
            y={c.y + (r > 30 ? -r - 6 : -DOT_PX - 8)}
            textAnchor="middle"
          >
            {z.name}
          </text>
        )}
        {editing && (
          <>
            <line className="map-zone-spoke" x1={c.x} y1={c.y} x2={c.x + handleAt} y2={c.y} />
            <circle
              className="map-zone-grip"
              cx={c.x}
              cy={c.y}
              aria-label="Drag to move the zone"
              onPointerDown={grab}
              onPointerUp={drop}
              onPointerMove={(e) => {
                if (!dragging(e)) return;
                const g = geoAt(e.clientX, e.clientY);
                patchZone({ latitude: round6(g.lat), longitude: round6(g.lon) }, base);
              }}
            />
            <circle
              className="map-zone-grip edge"
              cx={c.x + handleAt}
              cy={c.y}
              aria-label="Drag to resize the zone"
              onPointerDown={grab}
              onPointerUp={drop}
              onPointerMove={(e) => {
                if (!dragging(e)) return;
                const g = geoAt(e.clientX, e.clientY);
                // ponytail: on a circle smaller than the handle's minimum distance the first move jumps the radius up to that distance; the number box and slider are exact
                patchZone({ radius: clampRadius(distanceM(centre, g)) }, base);
              }}
            />
          </>
        )}
      </g>
    );
  };

  return (
    <svg className="map-layer map-zones" width={size.w} height={size.h} aria-label="Zones">
      {zones.map((z) => draw(shown(z, work), false))}
      {draft && draw({ entityId: 'new', zoneId: null, editable: true, ...draft }, true)}
    </svg>
  );
}
