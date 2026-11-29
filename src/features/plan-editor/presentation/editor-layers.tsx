'use client';
import type { PointerEvent as RPE } from 'react';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import type { Room, Sel, Wall } from '@/features/plans/domain/plan.model';
import { floorFill } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { hitOf } from '@/features/plan-editor/domain/hit.utils';
import { ACCENT, CYAN_LINE, INK } from '@/features/plan-editor/domain/plan-style.utils';
import { isSelected } from './editor-layer-shared';

/** Room floors: the pick area (tinted, outlined; selected rooms in the accent colour). Drawn under the walls. */
export function RoomFloors({
  rooms,
  sel,
  u,
  onDown,
}: {
  rooms: Room[];
  sel: Sel;
  u: number;
  onDown: (e: RPE, r: Room) => void;
}) {
  return rooms.map((r) => {
    const on = isSelected(sel, 'room', r.id);
    return (
      <g key={r.id} onPointerDown={(e) => onDown(e, r)} style={{ cursor: 'move' }}>
        <rect
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          fill={floorFill(r.floor)}
          stroke={on ? ACCENT : CYAN_LINE}
          strokeOpacity={on ? 1 : 0.5}
          strokeWidth={(on ? 0.05 : 0.025) * u}
          strokeDasharray={on ? undefined : `${0.16 * u} ${0.12 * u}`}
        />
        {on && (
          <rect
            x={r.x}
            y={r.y}
            width={r.w}
            height={r.h}
            fill={ACCENT}
            fillOpacity={0.08}
            pointerEvents="none"
          />
        )}
        <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" />
      </g>
    );
  });
}

/** Invisible pick strips over every wall (wider for a finger), plus the selected wall's highlight. */
export function WallPicks({
  walls,
  sel,
  px,
  touch,
  onDown,
}: {
  walls: Wall[];
  sel: Sel;
  px: number;
  touch: number;
  onDown: (e: RPE, w: Wall) => void;
}) {
  return walls.map((w) => (
    <g key={w.id} onPointerDown={(e) => onDown(e, w)} style={{ cursor: 'move' }}>
      <line
        x1={w.a.x}
        y1={w.a.y}
        x2={w.b.x}
        y2={w.b.y}
        stroke="transparent"
        strokeWidth={Math.max(0.4, (touch > 1 ? 44 : 0) * px)}
      />
      {isSelected(sel, 'wall', w.id) && (
        <>
          <line
            x1={w.a.x}
            y1={w.a.y}
            x2={w.b.x}
            y2={w.b.y}
            stroke={ACCENT}
            strokeWidth={Math.max(w.thickness ?? WALL_T, 3 * px) + 4 * px}
            strokeLinecap="square"
            pointerEvents="none"
          />
          <line
            x1={w.a.x}
            y1={w.a.y}
            x2={w.b.x}
            y2={w.b.y}
            stroke="url(#bp-wall)"
            strokeWidth={Math.max(w.thickness ?? WALL_T, 3 * px)}
            strokeLinecap="square"
            pointerEvents="none"
          />
        </>
      )}
    </g>
  ));
}

/** Wall end handles of the selected wall: dragging one moves every wall end at that corner. */
export function WallEndHandles({
  wall,
  px,
  touch,
  onDown,
}: {
  wall: Wall;
  px: number;
  touch: number;
  onDown: (e: RPE, which: 'a' | 'b') => void;
}) {
  return (['a', 'b'] as const).map((k) => {
    const p = wall[k];
    const s = 10 * px * touch;
    const h = hitOf(20 * px * touch, px, touch);
    return (
      <g key={k} onPointerDown={(e) => onDown(e, k)} style={{ cursor: 'crosshair' }}>
        <title>Drag to move this end of the wall</title>
        <rect x={p.x - h / 2} y={p.y - h / 2} width={h} height={h} fill="transparent" />
        <rect
          x={p.x - s / 2}
          y={p.y - s / 2}
          width={s}
          height={s}
          fill={INK}
          stroke={ACCENT}
          strokeWidth={1.5 * px}
        />
      </g>
    );
  });
}
