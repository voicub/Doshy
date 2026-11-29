import { outsideNormal, wallBounds } from '@/features/plan-editor/domain/blueprint.utils';
import { WALL_T, wallLen } from '@/features/plans/domain/geometry.utils';
import { shellWalls } from '@/features/garden/domain/fences.utils';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';
import { LINE, PAPER } from '@/features/plan-editor/domain/blueprint-paper.utils';

export const DIM = 'var(--lg-8fd0ff)'; // dimension linework
export const MONO = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, monospace',
  letterSpacing: '0.04em',
} as const;
const m2 = (n: number) => `${n.toFixed(2)}`;
/** A label with a paper-coloured outline so it stays readable over the rulings and hatches. */
const halo = (px: number) => ({
  ...MONO,
  paintOrder: 'stroke' as const,
  stroke: PAPER,
  strokeWidth: 3.5 * px,
  strokeLinejoin: 'round' as const,
});

type DimProps = {
  a: Pt;
  b: Pt;
  /** Signed distance of the dimension line from a-b along the left normal (-dy, dx); negative = the other side. */
  off: number;
  label: string;
  px: number;
  /** Extension lines from the measured points out to the dimension line (architectural), off for dimensions drawn inside a room. */
  ext?: boolean;
  bold?: boolean;
};

/** One architectural dimension: extension lines, a line with 45 degree tick marks, and the value centred above it, turned to read left to right or bottom to top. */
export function DimLine({ a, b, off, label, px, ext = true, bold }: DimProps) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return null;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const n = { x: -uy, y: ux };
  const p1 = { x: a.x + n.x * off, y: a.y + n.y * off };
  const p2 = { x: b.x + n.x * off, y: b.y + n.y * off };
  const s = Math.sign(off) || 1;
  const tick = 4 * px;
  const tx = (ux + n.x) * 0.7071 * tick; // tick mark: the line direction turned 45 degrees
  const ty = (uy + n.y) * 0.7071 * tick;
  let deg = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (deg >= 90 - 1e-6) deg -= 180;
  else if (deg < -90) deg += 180;
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const showText = len / px >= 34;
  // the label sits a little off the line on the side away from the measured object; its own "up" depends on how it was turned to read upright
  const lift = 5 * px;
  const rad = (deg * Math.PI) / 180;
  const above = Math.sin(rad) * n.x * s - Math.cos(rad) * n.y * s > 0;
  const lx = mx + n.x * s * lift;
  const ly = my + n.y * s * lift;
  return (
    <g pointerEvents="none" stroke={DIM} strokeWidth={px} fill="none">
      {ext && (
        <>
          <line
            x1={a.x + n.x * s * 3 * px}
            y1={a.y + n.y * s * 3 * px}
            x2={p1.x + n.x * s * 4 * px}
            y2={p1.y + n.y * s * 4 * px}
            strokeOpacity={0.7}
          />
          <line
            x1={b.x + n.x * s * 3 * px}
            y1={b.y + n.y * s * 3 * px}
            x2={p2.x + n.x * s * 4 * px}
            y2={p2.y + n.y * s * 4 * px}
            strokeOpacity={0.7}
          />
        </>
      )}
      <line
        x1={p1.x - ux * 3 * px}
        y1={p1.y - uy * 3 * px}
        x2={p2.x + ux * 3 * px}
        y2={p2.y + uy * 3 * px}
      />
      <line x1={p1.x - tx} y1={p1.y - ty} x2={p1.x + tx} y2={p1.y + ty} strokeWidth={px * 1.6} />
      <line x1={p2.x - tx} y1={p2.y - ty} x2={p2.x + tx} y2={p2.y + ty} strokeWidth={px * 1.6} />
      {showText && (
        <text
          transform={`translate(${lx} ${ly}) rotate(${deg})`}
          textAnchor="middle"
          dominantBaseline={above ? 'auto' : 'hanging'}
          fontSize={10.5 * px}
          fill={bold ? LINE : DIM}
          stroke="none"
          style={halo(px)}
          fontWeight={bold ? 600 : 400}
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Length of every exterior wall, on the outside. Interior walls are measured by the room dimensions instead. */
export function WallDimensions({ plan, px }: { plan: Plan; px: number }) {
  return (
    <>
      {plan.walls.map((w) => {
        const out = outsideNormal(plan, w);
        if (!out || wallLen(w) < 0.3) return null;
        const len = wallLen(w);
        const left = { x: -(w.b.y - w.a.y) / len, y: (w.b.x - w.a.x) / len };
        const side = left.x * out.x + left.y * out.y >= 0 ? 1 : -1;
        return (
          <DimLine
            key={w.id}
            a={w.a}
            b={w.b}
            off={side * (0.55 + (w.thickness ?? WALL_T) / 2)}
            label={m2(len)}
            px={px}
          />
        );
      })}
    </>
  );
}

/** Wall thickness in centimetres, small, beside the middle of every wall long enough to carry it. */
export function WallThickness({ plan, px }: { plan: Plan; px: number }) {
  return (
    <g
      pointerEvents="none"
      fontSize={8.5 * px}
      fill={DIM}
      fillOpacity={0.85}
      style={halo(px)}
      textAnchor="middle"
    >
      {plan.walls.map((w) => {
        const len = wallLen(w);
        if (len / px < 70) return null;
        const t = w.thickness ?? WALL_T;
        const ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
        let deg = (ang * 180) / Math.PI;
        if (deg > 90) deg -= 180;
        else if (deg <= -90) deg += 180;
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        const k = t / 2 + 7 * px;
        const mx = (w.a.x + w.b.x) / 2 + nx * k;
        const my = (w.a.y + w.b.y) / 2 + ny * k;
        return (
          <text
            key={w.id}
            transform={`translate(${mx} ${my}) rotate(${deg})`}
            dominantBaseline="middle"
          >
            {`t ${Math.round(t * 100)}`}
          </text>
        );
      })}
    </g>
  );
}

/** Clear interior width and depth of every room, drawn just inside its walls. */
export function RoomDimensions({ plan, px }: { plan: Plan; px: number }) {
  return (
    <>
      {plan.rooms
        .filter((r) => !r.parent && Math.min(r.w, r.h) >= 1)
        .map((r) => (
          <g key={r.id}>
            <DimLine
              a={{ x: r.x, y: r.y + r.h }}
              b={{ x: r.x + r.w, y: r.y + r.h }}
              off={-0.28}
              label={m2(r.w)}
              px={px}
              ext={false}
            />
            <DimLine
              a={{ x: r.x, y: r.y }}
              b={{ x: r.x, y: r.y + r.h }}
              off={-0.28}
              label={m2(r.h)}
              px={px}
              ext={false}
            />
          </g>
        ))}
    </>
  );
}

/** Overall width and depth of the building, outside the wall dimensions. */
export function OverallDimensions({ plan, px }: { plan: Plan; px: number }) {
  const b = wallBounds(shellWalls(plan.walls));
  if (!b) return null;
  return (
    <>
      <DimLine
        a={{ x: b.x0, y: b.y0 }}
        b={{ x: b.x1, y: b.y0 }}
        off={-1.5}
        label={m2(b.x1 - b.x0)}
        px={px}
        bold
      />
      <DimLine
        a={{ x: b.x0, y: b.y0 }}
        b={{ x: b.x0, y: b.y1 }}
        off={1.5}
        label={m2(b.y1 - b.y0)}
        px={px}
        bold
      />
    </>
  );
}
