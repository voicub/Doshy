import {
  openingTags,
  outsideNormal,
  roomArea,
  wallAxes,
  wallBounds,
} from '@/features/plan-editor/domain/blueprint.utils';
import { WALL_T, wallLen } from '@/features/plans/domain/geometry.utils';
import { shellWalls } from '@/features/garden/domain/fences.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { LINE, PAPER } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { DIM, MONO } from './dimensions';

const letter = (i: number) => String.fromCharCode(65 + (i % 26));

/** Structural grid: dash-dot axes through the walls with lettered (vertical walls) and numbered (horizontal walls) bubbles, like a drawing set. */
export function AxisGrid({ plan, px }: { plan: Plan; px: number }) {
  const shell = shellWalls(plan.walls);
  const b = wallBounds(shell);
  if (!b) return null;
  const { xs, ys } = wallAxes(shell);
  const top = b.y0 - 2.4;
  const left = b.x0 - 2.4;
  const r = 10 * px;
  const dash = `${12 * px} ${3 * px} ${2 * px} ${3 * px}`;
  const bubble = (cx: number, cy: number, text: string, key: string) => (
    <g key={key}>
      <circle cx={cx} cy={cy} r={r} fill={PAPER} stroke={DIM} strokeWidth={px} />
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={10 * px}
        fill={LINE}
        style={MONO}
      >
        {text}
      </text>
    </g>
  );
  return (
    <g pointerEvents="none" stroke={DIM} strokeOpacity={0.32} strokeWidth={px} fill="none">
      {xs.map((x, i) => (
        <line key={`vx${i}`} x1={x} y1={top + r} x2={x} y2={b.y1 + 0.8} strokeDasharray={dash} />
      ))}
      {ys.map((y, i) => (
        <line key={`hy${i}`} x1={left + r} y1={y} x2={b.x1 + 0.8} y2={y} strokeDasharray={dash} />
      ))}
      <g strokeOpacity={1}>
        {xs.map((x, i) => bubble(x, top, letter(i), `bx${i}`))}
        {ys.map((y, i) => bubble(left, y, String(i + 1), `by${i}`))}
      </g>
    </g>
  );
}

/** Door and window tags (D1, W1 ...) in small bubbles beside each opening, matching the schedule in the title block. */
export function OpeningTags({ plan, px }: { plan: Plan; px: number }) {
  const tags = openingTags(plan);
  return (
    <g pointerEvents="none">
      {plan.openings.map((o) => {
        const w = plan.walls.find((x) => x.id === o.wallId);
        const tag = tags[o.id];
        if (!w || !tag) return null;
        const len = wallLen(w);
        const ux = (w.b.x - w.a.x) / len;
        const uy = (w.b.y - w.a.y) / len;
        const out = outsideNormal(plan, w);
        const n = out ?? { x: -uy, y: ux };
        const k = (w.thickness ?? WALL_T) / 2 + 12 * px;
        const cx = w.a.x + ux * o.t * len + n.x * k;
        const cy = w.a.y + uy * o.t * len + n.y * k;
        return (
          <g key={o.id}>
            <circle
              cx={cx}
              cy={cy}
              r={8.5 * px}
              fill={PAPER}
              stroke={o.type === 'door' ? LINE : DIM}
              strokeWidth={px}
            />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={8 * px}
              fill={LINE}
              style={MONO}
            >
              {tag}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Third line of a room label: net floor area. */
export const areaLabel = (plan: Pick<Plan, 'rooms'>, room: Plan['rooms'][number]) =>
  `${roomArea(plan, room).toFixed(2)} m²`;
