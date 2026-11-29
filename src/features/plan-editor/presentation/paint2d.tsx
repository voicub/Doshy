import { groundAt, groundPolygon } from '@/features/garden/domain/ground.utils';
import { pickSurface } from '@/features/polyhaven/domain/materials.utils';
import { paintReach } from '@/features/plan-editor/application/paint-at.utils';
import type { Plan, Pt, Wall } from '@/features/plans/domain/plan.model';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';
import { PillarShape } from './pillars';

const faceOffset = (w: Wall, face: 'A' | 'B') => {
  const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
  const k = face === 'A' ? 1 : -1;
  return { x: (-(w.b.y - w.a.y) / len) * k, y: ((w.b.x - w.a.x) / len) * k };
};

/** Shows what a click would paint: the room under the pointer, or the wall face nearest to it (both faces with Shift). */
export function PaintHover({
  plan,
  at,
  px,
  both,
}: {
  plan: Plan;
  at: Pt;
  px: number;
  both: boolean;
}) {
  const hit = pickSurface(plan, at, paintReach(px));
  if (!hit) {
    const g = groundAt(plan, at);
    const shape =
      g &&
      (g.type === 'path'
        ? plan.paths?.find((x) => x.id === g.id)
        : plan.ground?.find((x) => x.id === g.id));
    return shape ? (
      <polygon
        points={groundPolygon(shape)
          .map((q) => `${q.x},${q.y}`)
          .join(' ')}
        fill={ACCENT}
        fillOpacity={0.12}
        stroke={ACCENT}
        strokeWidth={2 * px}
        pointerEvents="none"
      />
    ) : null;
  }
  if (hit.type === 'pillar') {
    const it = plan.items.find((x) => x.id === hit.id);
    return it ? (
      <PillarShape
        it={it}
        fill={ACCENT}
        fillOpacity={0.2}
        stroke={ACCENT}
        strokeWidth={2 * px}
        pointerEvents="none"
      />
    ) : null;
  }
  if (hit.type === 'room') {
    const r = plan.rooms.find((x) => x.id === hit.id);
    return r ? (
      <rect
        x={r.x}
        y={r.y}
        width={r.w}
        height={r.h}
        fill={ACCENT}
        fillOpacity={0.12}
        stroke={ACCENT}
        strokeWidth={2 * px}
        pointerEvents="none"
      />
    ) : null;
  }
  const w = plan.walls.find((x) => x.id === hit.id);
  if (!w) return null;
  const d = Math.max(w.thickness ?? 0.12, 3 * px) / 2 + 2 * px;
  return (
    <g pointerEvents="none">
      {(both ? (['A', 'B'] as const) : ([hit.face] as const)).map((f) => {
        const o = faceOffset(w, f);
        return (
          <line
            key={f}
            x1={w.a.x + o.x * d}
            y1={w.a.y + o.y * d}
            x2={w.b.x + o.x * d}
            y2={w.b.y + o.y * d}
            stroke={ACCENT}
            strokeWidth={3 * px}
            strokeLinecap="square"
          />
        );
      })}
    </g>
  );
}
