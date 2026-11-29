'use client';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import { roomGroup } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import type { Plan, Pt, Room } from '@/features/plans/domain/plan.model';
import { Dim } from './plan-bits';
import { ACCENT, INK, MONO } from '@/features/plan-editor/domain/plan-style.utils';
import { LABEL, haloOf, sizeText } from './editor-layer-shared';
import type { Scale } from './editor-layer-shared';

/** The wall being drawn: a dashed line from its start to the pointer, with its length. */
export function WallDraft({
  start,
  cur,
  u,
  px,
  touch,
}: { start: Pt; cur: Pt } & Scale & { touch: number }) {
  return (
    <>
      <line
        x1={start.x}
        y1={start.y}
        x2={cur.x}
        y2={cur.y}
        stroke={ACCENT}
        strokeWidth={WALL_T}
        strokeDasharray="0.2 0.1"
        pointerEvents="none"
      />
      {touch > 1 && (
        <circle
          cx={start.x}
          cy={start.y}
          r={7 * px}
          fill={ACCENT}
          stroke={INK}
          strokeWidth={1.5 * px}
          pointerEvents="none"
        />
      )}
      {(touch === 1 || cur.x !== start.x || cur.y !== start.y) && (
        <Dim
          a={start}
          b={cur}
          u={u}
          text={`${Math.hypot(cur.x - start.x, cur.y - start.y).toFixed(2)} m`}
        />
      )}
    </>
  );
}

/** A rectangle being dragged out (a room, or a stairs opening when `dashed`): tinted, with its size at the centre. */
export function RectDraft({
  start,
  cur,
  u,
  dashed,
}: {
  start: Pt;
  cur: Pt;
  u: number;
  dashed?: boolean;
}) {
  const [w, h] = [Math.abs(cur.x - start.x), Math.abs(cur.y - start.y)];
  return (
    <>
      <rect
        x={Math.min(cur.x, start.x)}
        y={Math.min(cur.y, start.y)}
        width={w}
        height={h}
        fill={ACCENT}
        fillOpacity={0.1}
        stroke={ACCENT}
        strokeWidth={0.04 * u}
        strokeDasharray={dashed ? `${0.14 * u} ${0.1 * u}` : undefined}
        pointerEvents="none"
      />
      <text
        x={(cur.x + start.x) / 2}
        y={(cur.y + start.y) / 2}
        fontSize={0.26 * u}
        textAnchor="middle"
        fill={LABEL}
        style={{ ...MONO, ...haloOf(u) }}
        pointerEvents="none"
      >
        {`${sizeText(w, h)} m`}
      </text>
    </>
  );
}

/** The room being dragged, with its alcoves, outlined. */
export function DragRoomOutline({ plan, room, px }: { plan: Plan; room: Room; px: number }) {
  return roomGroup(plan, plan.rooms.find((r) => r.id === room.parent) ?? room).map((r) => (
    <rect
      key={r.id}
      x={r.x}
      y={r.y}
      width={r.w}
      height={r.h}
      fill={ACCENT}
      fillOpacity={0.08}
      stroke={ACCENT}
      strokeWidth={2 * px}
      pointerEvents="none"
    />
  ));
}
