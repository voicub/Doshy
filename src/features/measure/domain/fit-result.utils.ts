// "Does it fit here?": the piece being tried, what surrounds it on a level and the verdict for the ghost where the pointer put it. Pure: the hooks of
// src/features/measure/application/use-fit-result.ts only memoise these.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Piece } from '@/features/catalog/domain/fit-catalog.utils';
import { openingTags } from '@/features/plan-editor/domain/blueprint.utils';
import { classify, corners, type Footprint } from '@/features/plan-editor/domain/placement.utils';
import {
  defaultSwing,
  doorSector,
  fitVerdict,
  wallObstacles,
  type DoorZone,
  type Obstacle,
  type Swing,
  type Verdict,
} from '@/features/measure/domain/fit.utils';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';

/** The piece being tried: its size, name and whether its doors open outward (the piece's own default unless the owner chose). */
export type Trying = { w: number; d: number; label: string; swing: Swing | null };

/** What the fit tool holds about the piece (see fit-ui.store.ts). */
export type TryingInput = {
  piece: Piece | null;
  custom: boolean;
  cw: number;
  cd: number;
  opens: boolean | null;
  leaf: number | null;
};

/** What is being tried, from the chosen catalogue piece or the custom size. Null with nothing chosen. */
export function tryingOf({ piece, custom, cw, cd, opens, leaf }: TryingInput): Trying | null {
  const base = custom ? { kind: '', label: 'your piece', w: cw, d: cd } : piece;
  if (!base || !(base.w > 0 && base.d > 0)) return null;
  const on = opens ?? defaultSwing(base.kind, base.label, base.w) !== null;
  const depth = leaf ?? (base.w >= 0.8 ? base.w / 2 : base.w);
  return { w: base.w, d: base.d, label: base.label, swing: on && depth > 0 ? { depth } : null };
}

export type Surroundings = { furniture: Obstacle[]; doors: DoorZone[]; obstacles: Obstacle[] };

/** The floor furniture of the level (what takes room on the floor: not rugs, wall-mounted or ceiling pieces), and with the walls everything that stops a piece; the open-door areas of its doors. */
export function surroundingsOf(plan: Plan): Surroundings {
  const furniture: Obstacle[] = plan.items.flatMap((it) => {
    const def = CATALOG[it.kind];
    return def && !it.mount && classify(def, it.kind) === 'floor'
      ? [
          {
            id: it.id,
            label: def.label.toLowerCase(),
            wall: false,
            poly: corners({ x: it.x, y: it.y, w: it.w, d: it.d, rot: it.rot }),
          },
        ]
      : [];
  });
  const tags = openingTags(plan);
  const doors: DoorZone[] = plan.openings.flatMap((o) => {
    const w = plan.walls.find((x) => x.id === o.wallId);
    return o.type === 'door' && w
      ? [{ id: o.id, label: tags[o.id] ?? 'door', poly: doorSector(o, w) }]
      : [];
  });
  return { furniture, doors, obstacles: [...wallObstacles(plan.walls), ...furniture] };
}

export type FitResult = {
  trying: Trying | null;
  ghost: Footprint | null;
  verdict: Verdict | null;
  furniture: Obstacle[];
};

/** The ghost where the pointer put it and what the check says about it. */
export function fitResultOf(i: {
  trying: Trying | null;
  at: Pt | null;
  turned: boolean;
  walkway: number;
  surroundings: Surroundings;
}): FitResult {
  const { trying, at, turned, walkway, surroundings } = i;
  const { furniture, doors, obstacles } = surroundings;
  if (!trying || !at) return { trying, ghost: null, verdict: null, furniture };
  const ghost: Footprint = { x: at.x, y: at.y, w: trying.w, d: trying.d, rot: turned ? 90 : 0 };
  return {
    trying,
    ghost,
    verdict: fitVerdict({ ghost, obstacles, doors, walkway, swing: trying.swing }),
    furniture,
  };
}
