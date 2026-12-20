import { ShaderMaterial } from 'three';
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { classifyState } from '@/features/devices/domain/entity-class.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';

/** Every point-light shadow costs one texture unit in every lit material's shader (16 is the WebGL floor; the sun, wall textures and the env map use the rest). */
const MAX_POINT_SHADOWS = 9;
/** A lit lamp re-renders its shadow map every this many frames (live view, scene static) or this many (editing views, furniture being dragged). Each lamp starts at a random phase so the passes spread over the frames. */
export const SHADOW_EVERY = 20;
export const SHADOW_EVERY_EDIT = 5;
export const SHADOW_MAP = 384;

/** Depth material that writes nothing. Assigned as `customDistanceMaterial` an object casts no shadow into point lights (a lamp's own shade, the desk its LED sits in);
 *  assigned as `customDepthMaterial` it casts none into the sun. */
export const NO_SHADOW = new ShaderMaterial({
  vertexShader:
    'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'void main() { discard; }',
});

/**
 * Real light fixtures cast a pool and a point light; other appliances only light their own glow parts. A switch on a light fixture is a lamp unless it says it is something else:
 * the "Fan" gang of a two gang switch drawn as a ceiling light must not light the room (src/features/devices/domain/entity-class.utils.ts). `st` gives that name.
 */
export const emitsLight = (
  entity: string | undefined,
  def: Def,
  kind: string,
  st?: HAState,
): boolean => {
  const domain = entity ? domainOf(entity) : undefined;
  if (domain === 'light') return true;
  if (!entity || !def.light || kind === 'echo_dot') return false;
  if (domain === 'media_player') return true;
  return domain === 'switch' && classifyState(entity, st, kind).cls === 'light';
};

type Ranking = {
  states: Record<string, HAState> | undefined;
  ids: Set<string>;
  rank: Map<string, number>;
};
const cache = new WeakMap<Item[], Ranking>();

/** Lamps that can carry a real point light, ceiling fixtures first (they light whole rooms), then the others. Recomputed once per new states object: a name can turn a switch into a fan. */
function ranked(items: Item[], states?: Record<string, HAState>): Ranking {
  const hit = cache.get(items);
  if (hit && hit.states === states) return hit;
  const order = items
    .flatMap((it) => {
      const def = CATALOG[it.kind];
      if (!def || !emitsLight(it.entity, def, it.kind, it.entity ? states?.[it.entity] : undefined))
        return [];
      const y = ((def.light?.y ?? def.h * 0.8) * it.h) / def.h + (it.elev ?? 0);
      return [{ id: it.id, ceiling: y > 1.8 && def.cat !== 'Garden' }]; // street lights are tall but outdoors: they never outrank room lamps
    })
    .sort((a, b) => Number(b.ceiling) - Number(a.ceiling));
  const r = {
    states,
    ids: new Set(order.slice(0, MAX_POINT_SHADOWS).map((o) => o.id)),
    rank: new Map(order.map((o, i) => [o.id, i])),
  };
  cache.set(items, r);
  return r;
}

/** Which lamps get a shadow-casting point light: ceiling fixtures first, up to MAX_POINT_SHADOWS. */
export const pointShadowIds = (items: Item[], states?: Record<string, HAState>): Set<string> =>
  ranked(items, states).ids;

/** A lamp's place in line for a real point light (0 = first; Infinity = not a lamp). The tiers hand real lights only to the first few (`pointLights`). */
export const lampRank = (items: Item[], id: string, states?: Record<string, HAState>): number =>
  ranked(items, states).rank.get(id) ?? Infinity;
