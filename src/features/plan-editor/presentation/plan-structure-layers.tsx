'use client';
import type { PointerEvent as RPE } from 'react';
import { CATALOG, isPillar } from '@/features/catalog/domain/catalog.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Opening, SelType, SlabVoid } from '@/features/plans/domain/plan.model';
import { levelAbove, turnVoid } from '@/features/plans/domain/voids.utils';
import { WallPicks } from './editor-layers';
import { CutWalls } from './level-below';
import { isSelected } from './editor-layer-shared';
import LampMarks from '@/features/garden/presentation/lamp-marks';
import OpeningMark from './opening-mark';
import { SolidShape } from './plan-bits';
import { PillarLayer } from './pillars';
import StairwellMark from './stairwell-mark';
import { inOneStep } from '@/features/plan-editor/application/one-step.utils';
import { openingDrag } from '@/features/plan-editor/application/grabs.utils';
import type { PlanLayersProps } from './plan-layer-props.model';

/** Flip a door's hinge end or the side it opens to: one undo step. */
const flipDoor = (o: Opening, what: 'hinge' | 'side') => {
  const patch =
    what === 'hinge'
      ? { hinge: o.hinge === 'end' ? ('start' as const) : ('end' as const) }
      : { swing: o.swing === 'right' ? ('left' as const) : ('right' as const) };
  inOneStep(() => useStore.getState().patch('opening', o.id, patch));
};
/** Quarter turn of a stairs opening: one undo step. */
const turnVoidNow = (v: SlabVoid) =>
  inOneStep(() => useStore.getState().patch('void', v.id, turnVoid(v)));

/** Cut walls, columns, stairs openings, wall picks, pillars and doors/windows. */
export function StructureLayers({
  full,
  plan,
  activeLevel,
  sel,
  tiny,
  showDims,
  hatchOf,
  u,
  px,
  touch,
  pointer,
}: PlanLayersProps) {
  const isSel = (type: SelType, id: string) => isSelected(sel, type, id);
  const myVoids = (full.voids ?? []).filter((v) => levelIdOf(full, v) === activeLevel);
  const upLevel = levelAbove(full, activeLevel);
  const upVoids = upLevel
    ? (full.voids ?? []).filter((v) => levelIdOf(full, v) === upLevel.id)
    : [];
  const pillars = plan.items.filter((it) => isPillar(it.kind));
  return (
    <>
      <CutWalls walls={plan.walls} hatchOf={hatchOf} px={px} />
      {/* structural columns and risers stay in plan mode, hatched like concrete */}
      <g pointerEvents="none">
        {plan.items.map((it) =>
          CATALOG[it.kind] ? <SolidShape key={it.id} it={it} def={CATALOG[it.kind]} /> : null,
        )}
      </g>
      <LampMarks items={plan.items} px={px} />
      {/* stairs openings: the hole in the floor above shows as a dashed UP, holes in this floor as hatched DN */}
      {upVoids.map((v) => (
        <StairwellMark key={v.id} v={v} mode="up" u={u} px={px} />
      ))}
      {myVoids.map((v) => (
        <StairwellMark
          key={v.id}
          v={v}
          mode="down"
          selected={isSel('void', v.id)}
          showDims={showDims}
          u={u}
          px={px}
          touch={touch}
          onDown={
            v.auto
              ? undefined
              : (e) => pointer.startDrag(e, 'void', v.id, { kind: 'void', x: v.x, y: v.y })
          }
          onCorner={v.auto ? undefined : (e, c) => pointer.startVoidCorner(e, v, c)}
          onTurn={v.auto ? undefined : () => turnVoidNow(v)}
        />
      ))}
      <WallPicks
        walls={plan.walls}
        sel={sel}
        px={px}
        touch={touch}
        onDown={(e, w) => pointer.startDrag(e, 'wall', w.id, { kind: 'wall', a: w.a, b: w.b })}
      />
      {/* pillars are picked above the walls: a column in a facade is grabbed before the wall behind it */}
      <PillarLayer
        items={pillars}
        selId={sel?.type === 'item' ? sel.id : undefined}
        u={u}
        px={px}
        touch={touch}
        onDown={(e, it) =>
          pointer.startDrag(e, 'item', it.id, (raw) => ({
            kind: 'item',
            x: it.x,
            y: it.y,
            off: { x: it.x - raw.x, y: it.y - raw.y },
          }))
        }
        onGrip={pointer.startPillarGrip}
      />
      {plan.openings.map((o) => {
        const w = plan.walls.find((x) => x.id === o.wallId);
        const onDown = (e: RPE) =>
          pointer.startDrag(e, 'opening', o.id, (raw) => openingDrag(o, w, raw));
        return w ? (
          <OpeningMark
            key={o.id}
            o={o}
            wall={w}
            plan={plan}
            on={isSel('opening', o.id)}
            quiet={tiny && !showDims}
            u={u}
            px={px}
            touch={touch}
            onDown={onDown}
            onFlip={(what) => flipDoor(o, what)}
          />
        ) : null;
      })}
    </>
  );
}
