'use client';
import { planOfLevel } from '@/features/plans/domain/levels.utils';
import { RoomFloors } from './editor-layers';
import { LevelBelow } from './level-below';
import { GroundLayer } from '@/features/garden/presentation/ground-mark';
import HallwayMark from './hallway-mark';
import { ticks } from './plan-bits';
import { MONO } from '@/features/plan-editor/domain/plan-style.utils';
import { ROOM_DRAG } from '@/features/plan-editor/application/grabs.utils';
import { TraceUnderlay } from '@/features/trace/presentation/trace-layer';
import DaylightOverlay from '@/features/daylight/presentation/daylight-overlay';
import type { PlanLayersProps } from './plan-layer-props.model';

/** Axis ticks, garden ground, room floors, the level below and the hallway. */
export function BackdropLayers({
  full,
  plan,
  activeLevel,
  lower,
  sel,
  tool,
  vb,
  u,
  dpx,
  pointer,
}: PlanLayersProps) {
  const below = lower ? planOfLevel(full, lower.id) : null;
  return (
    <>
      <TraceUnderlay trace={full.trace} />
      <g fontSize={0.22 * u} fill="rgb(var(--dim-rgb) / 0.8)" style={MONO} pointerEvents="none">
        {ticks(vb.x, vb.w).map((x) => (
          <text key={`x${x}`} x={x + 0.1 * u} y={vb.y + 0.4 * u}>
            {x}
          </text>
        ))}
        {ticks(vb.y, vb.h).map((y) => (
          <text key={`y${y}`} x={vb.x + 0.1 * u} y={y - 0.1 * u}>
            {y}
          </text>
        ))}
      </g>
      <GroundLayer
        plan={plan}
        selId={sel?.type === 'ground' || sel?.type === 'path' ? sel.id : undefined}
        tool={tool}
        u={u}
        onGrab={pointer.grabGround}
      />
      <RoomFloors
        rooms={plan.rooms}
        sel={sel}
        u={u}
        onDown={(e, r) =>
          e.pointerType === 'touch'
            ? pointer.panRoom(e, r.id)
            : pointer.startDrag(e, 'room', r.id, ROOM_DRAG)
        }
      />
      <DaylightOverlay level={activeLevel} />
      {below && lower && <LevelBelow below={below} name={lower.name} vb={vb} u={u} />}
      <HallwayMark plan={full} level={activeLevel} u={u} px={dpx} />
    </>
  );
}
