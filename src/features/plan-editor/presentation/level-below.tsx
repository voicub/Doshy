'use client';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import type { Plan, Wall } from '@/features/plans/domain/plan.model';
import { LINE, wallFill } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { MONO } from '@/features/plan-editor/domain/plan-style.utils';

/** The level below: hairline walls and room outlines at 25 percent, so walls line up floor to floor. */
export function LevelBelow({
  below,
  name,
  vb,
  u,
}: {
  below: Plan;
  name: string;
  vb: { x: number; y: number; h: number };
  u: number;
}) {
  return (
    <g
      opacity={0.25}
      pointerEvents="none"
      fill="none"
      stroke="var(--plan-line)"
      strokeWidth={0.03 * u}
    >
      {below.rooms.map((r) => (
        <rect
          key={r.id}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          strokeDasharray={`${0.12 * u} ${0.08 * u}`}
        />
      ))}
      {below.walls.map((w) => (
        <line
          key={w.id}
          x1={w.a.x}
          y1={w.a.y}
          x2={w.b.x}
          y2={w.b.y}
          strokeWidth={WALL_T * 1.4}
          strokeLinecap="square"
        />
      ))}
      {below.rooms
        .filter((r) => !r.parent)
        .map((r) => (
          <text
            key={`t${r.id}`}
            x={r.x + r.w / 2}
            y={r.y + r.h / 2}
            textAnchor="middle"
            fontSize={0.22 * u}
            fill="var(--plan-line)"
            stroke="none"
            style={MONO}
          >
            {r.name}
          </text>
        ))}
      <text
        x={vb.x + 0.2 * u}
        y={vb.y + vb.h - 0.3 * u}
        fontSize={0.22 * u}
        fill="var(--plan-line)"
        stroke="none"
        style={MONO}
      >{`UNDERLAY: ${name.toUpperCase()}`}</text>
    </g>
  );
}

/** Cut walls, drawn as section: light outline first, then the hatched body, so joints merge into one outline. */
export function CutWalls({
  walls,
  hatchOf,
  px,
}: {
  walls: Wall[];
  hatchOf: Record<string, Wall['style']>;
  px: number;
}) {
  return (
    <g pointerEvents="none">
      {walls.map((w) => (
        <line
          key={`o${w.id}`}
          x1={w.a.x}
          y1={w.a.y}
          x2={w.b.x}
          y2={w.b.y}
          stroke={LINE}
          strokeWidth={Math.max(w.thickness ?? WALL_T, 3 * px) + 2 * px}
          strokeLinecap="square"
        />
      ))}
      {walls.map((w) => (
        <line
          key={`f${w.id}`}
          x1={w.a.x}
          y1={w.a.y}
          x2={w.b.x}
          y2={w.b.y}
          stroke={wallFill(hatchOf[w.id] ?? w.style)}
          strokeWidth={Math.max(w.thickness ?? WALL_T, 3 * px)}
          strokeLinecap="square"
        />
      ))}
    </g>
  );
}
