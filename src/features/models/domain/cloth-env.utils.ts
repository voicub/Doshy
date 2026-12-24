import { isOpenState, type HAState } from '@/features/devices/domain/ha-state.model';
import { openingPoint, roomAtLevel } from '@/features/plans/domain/geometry.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { roomFans } from '@/features/plans/domain/room-fans.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import {
  airSources,
  exposureOf,
  pickColliders,
  type AirSource,
  type Obstacle,
} from './cloth-wind.utils';
import type { Collider } from './cloth-sim.utils';

/**
 * What a model curtain feels and hangs against, read from the plan and Home Assistant's states: the open windows and doors beside it, the running fans of its room and the
 * boxes of the pieces in front of it (`cloth-wind.utils.ts` does the maths). `key` changes only when something that matters changed, so a state poll that moves other
 * entities renders nothing.
 */
export type ClothEnv = {
  key: string;
  at: { x: number; y: number };
  rotDeg: number;
  sources: AirSource[];
  /** 0..1: how near an open window or door is (the outdoor wind blows only while it is above zero). */
  exposure: number;
  colliders: Collider[];
};

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const unit = (x: number, y: number) => {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
};

/** How hard a fan runs, 0..1: its speed when it says one, else full while it is on, nothing when it is off or unavailable. */
function fanSpeed(st: HAState | undefined): number {
  if (!st || st.state !== 'on') return 0;
  const p = st.attributes.percentage;
  return typeof p === 'number' && Number.isFinite(p) ? Math.min(1, Math.max(0.2, p / 100)) : 1;
}

/** `shape` says whether a catalog kind hangs on a wall (undefined for a kind this device does not know): wall pieces are no obstacle. Heights come from the items themselves. */
export type KindShape = (kind: string) => { wall: boolean } | undefined;

export function clothEnvOf(
  plan: Plan,
  states: Record<string, HAState>,
  item: Item,
  shape: KindShape,
): ClothEnv {
  const at = { x: item.x, y: item.y };
  const level = levelIdOf(plan, item);
  const openings = plan.openings.flatMap((o) => {
    if (!o.entity || !isOpenState(states[o.entity]) || levelIdOf(plan, o) !== level) return [];
    const p = openingPoint(plan, o);
    const w = plan.walls.find((x) => x.id === o.wallId);
    if (!p || !w) return [];
    // the wall's normal on the side the curtain is on: a draught comes in that way
    let n = unit(-(w.b.y - w.a.y), w.b.x - w.a.x);
    if (n.x * (at.x - p.x) + n.y * (at.y - p.y) < 0) n = { x: -n.x, y: -n.y };
    return [{ at: p, inward: n }];
  });
  const room = roomAtLevel(plan, level, at.x, at.y);
  const fans = room
    ? roomFans(plan, room, states).flatMap((id) => {
        const speed = fanSpeed(states[id]);
        if (speed <= 0) return [];
        const piece = plan.items.find((i) => i.entity === id);
        return [
          {
            at: piece
              ? { x: piece.x, y: piece.y }
              : { x: room.x + room.w / 2, y: room.y + room.h / 2 },
            speed,
          },
        ];
      })
    : [];
  const obstacles: Obstacle[] = plan.items.flatMap((o) => {
    const s =
      o.id === item.id || o.mount || levelIdOf(plan, o) !== level ? undefined : shape(o.kind);
    if (!s || s.wall) return [];
    const y0 = o.elev ?? 0;
    return [{ at: { x: o.x, y: o.y }, rotDeg: o.rot, w: o.w, d: o.d, y0, y1: y0 + o.h }];
  });
  const rotDeg = item.rot;
  const input = { at, rotDeg, openings, fans };
  const sources = airSources(input);
  const exposure = exposureOf(input);
  const colliders = pickColliders(
    { at, rotDeg, w: item.w, d: item.d, h: item.h, elev: item.elev ?? 0 },
    obstacles,
  );
  const key = [
    [at.x, at.y, rotDeg, item.w, item.d, item.h, item.elev ?? 0].map(r3).join(','),
    ...sources.map((s) => [s.dx, s.dz, s.ms].map(r3).join(',')),
    r3(exposure),
    ...colliders.map((c) => [c.cx, c.cz, c.hx, c.hz, c.cos, c.sin, c.y0, c.y1].map(r3).join(',')),
  ].join('|');
  return { key, at, rotDeg, sources, exposure, colliders };
}
