// The thin lines of the Electrical layer: from the consumer unit up to the ceiling, along the ceiling in two straight legs, down to the item or the centre of the room.
// A drawn schematic, not the real cable run (the owner has no way to say where the cable really goes): it shows WHICH breaker feeds WHAT. Pure.
import { elevationOf, findLevel, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { circuitsOf, panelOf, PANEL_KIND } from './circuits.utils';
import type { Circuit } from './infra.model';

export type P3 = { x: number; y: number; z: number };
export type CircuitPath = {
  circuit: string;
  /** The item or room id at the far end. */
  target: string;
  kind: 'item' | 'room';
  /** The level the far end is on: the 3D layer draws the run there. */
  level: string;
  pts: P3[];
  /** Length of the polyline in metres. */
  length: number;
};

const CEILING_GAP = 0.25; // the run sits this far under the ceiling
const PANEL_Z = 1.55; // a consumer unit is read at chest height
const SOCKET_Z = 0.3;

const lengthOf = (pts: readonly P3[]) =>
  pts.reduce(
    (s, p, i) =>
      i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y, p.z - pts[i - 1].z) : 0,
    0,
  );

/** Where on the item the cable ends: a socket low on the wall, anything on a shelf or ceiling at its own height, else the middle of the piece. */
const endZ = (i: Item): number =>
  (i.elev ?? 0) + (i.kind === 'ut_socket' ? SOCKET_Z : Math.min(i.h / 2, 1.2));

/** The run to one end point: up, along x, along y, down. Collapses repeated points so a target straight above the panel is not a zero-length leg. */
export function runTo(from: P3, to: P3, ceiling: number): P3[] {
  const raw: P3[] = [
    from,
    { x: from.x, y: from.y, z: ceiling },
    { x: to.x, y: from.y, z: ceiling },
    { x: to.x, y: to.y, z: ceiling },
    to,
  ];
  return raw.filter(
    (p, i) => !i || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y, p.z - raw[i - 1].z) > 1e-6,
  );
}

/** Every run of one circuit. A circuit without a consumer unit on the plan has no runs: there is nothing to start from. */
export function circuitPaths(plan: Plan, c: Circuit): CircuitPath[] {
  const panel = panelOf(plan, c);
  if (!panel) return [];
  const pe = elevationOf(plan, levelIdOf(plan, panel));
  const from: P3 = { x: panel.x, y: panel.y, z: pe + (panel.elev ?? 0) + PANEL_Z };
  const out: CircuitPath[] = [];
  const add = (target: string, kind: 'item' | 'room', to: P3, level: string) => {
    const ceiling = elevationOf(plan, level) + findLevel(plan, level).height - CEILING_GAP;
    const pts = runTo(from, to, ceiling);
    out.push({ circuit: c.id, target, kind, level, pts, length: lengthOf(pts) });
  };
  // an item fed through its room gets no run of its own: the room's run covers it
  const direct = new Set(c.items ?? []);
  for (const i of plan.items) {
    if (!direct.has(i.id) || i.kind === PANEL_KIND) continue;
    const level = levelIdOf(plan, i);
    add(i.id, 'item', { x: i.x, y: i.y, z: elevationOf(plan, level) + endZ(i) }, level);
  }
  for (const r of plan.rooms) {
    if (!c.rooms?.includes(r.id)) continue;
    const level = levelIdOf(plan, r);
    add(
      r.id,
      'room',
      { x: r.x + r.w / 2, y: r.y + r.h / 2, z: elevationOf(plan, level) + 2.1 },
      level,
    );
  }
  return out;
}

/** All runs of all circuits, for the 3D layer. */
export const allPaths = (plan: Plan): CircuitPath[] =>
  circuitsOf(plan).flatMap((c) => circuitPaths(plan, c));
