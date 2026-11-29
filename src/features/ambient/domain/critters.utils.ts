// Living animals: rig types, idle animation and optional roaming. Pure and allocation-free per frame (src/features/ambient/presentation/critter.tsx drives it from useFrame).
// Only `import type` here: catalog.animals.ts (and so catalog.ts) pulls this file in, so it must not import the catalog back. The plan-reading half is src/features/ambient/domain/critter-world.utils.ts.
import type { Item } from '@/features/plans/domain/plan.model';
import { clamp, type V3 } from '@/core/utils/math-util.utils';

export type Pose = 'stand' | 'sit' | 'lie';
/** What a bone does. Legs are named by position (F front, B back, L/R sides); a bird or a rabbit's pair of hind legs use the B pair, a two-legged bird the F pair. */
export type Role =
  | 'head'
  | 'tail'
  | 'earL'
  | 'earR'
  | 'eyes'
  | 'legFL'
  | 'legFR'
  | 'legBL'
  | 'legBR'
  | 'wingL'
  | 'wingR';
/** A group of catalog parts (indices into Def.parts) that swings about `pivot` (footprint coords). `parent` = index of the bone it is attached to (a head carries its ears and eyes). */
export type Bone = { role: Role; pivot: V3; parent?: number; parts: number[] };
/** How an animal behaves and moves. */
export type Kind = 'dog' | 'cat' | 'hop' | 'small' | 'fowl' | 'hoof' | 'slow';

export type CritterSpec = {
  kind: Kind;
  bones: Bone[];
  /** Natural coat colours offered as chips (the first is the model's own). */
  coats: string[];
  /** Poses the model can take (chips: Stand / Sit / Lie). Always includes "stand". */
  poses: Pose[];
  /** Hip pivot (y, z) the body tilts about when sitting. */
  hip: [number, number];
  /** Pitch (rad) of the body when sitting. 0 for birds and hooved animals (they fold down instead). */
  sitPitch: number;
  /** How far (m) the body sinks when sitting / lying. */
  sitDrop: number;
  lieDrop: number;
  /** Body radius (m) used to keep clear of walls while wandering. */
  r: number;
  /** Radius the "Let it wander" chip starts with; 0 = it cannot wander (perched, caged). Absent = the kind's usual. */
  roam?: number;
};

/** A critter kind is any catalog id starting an_ ; houses and structures share the prefix, only `Def.critter` ones live. */
export const isAnimalKind = (kind: string) => kind.startsWith('an_');

/** An animal linked to a pet tracker (device_tracker / person): "home" or "away" (shown as a ghost). Same rule as a car (src/features/cars/domain/cars.utils.ts carPresence). */
export function critterPresence(
  kind: string,
  entity: string | undefined,
  state: string | undefined,
): 'home' | 'away' | undefined {
  if (!isAnimalKind(kind) || !entity || !/^(device_tracker|person)\./.test(entity))
    return undefined;
  return state === 'home' ? 'home' : state === 'not_home' ? 'away' : undefined;
}

export const SCALE_MIN = 0.6;
export const SCALE_MAX = 1.6;
export const ROAM_MAX = 6;
const SPEED_MIN = 0.5;
const SPEED_MAX = 2;

/** Per-piece options of an animal, read from Item.params with defaults. */
export function critterParams(params: Item['params'], spec: CritterSpec) {
  const roam =
    typeof params?.roam === 'number' && params.roam > 0 && spec.roam !== 0
      ? clamp(params.roam, 0.3, ROAM_MAX)
      : 0;
  const speed = typeof params?.speed === 'number' ? clamp(params.speed, SPEED_MIN, SPEED_MAX) : 1;
  const p = params?.pose;
  const pose: Pose = (p === 'sit' || p === 'lie') && spec.poses.includes(p) ? p : 'stand';
  return { roam, speed, pose };
}

/** A plain word for a coat colour (chip tooltips and screen-reader names). */
export function coatName(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 510;
  if (l < 0.2) return 'Black';
  if (l > 0.88) return 'White';
  if (max - min < 28) return l > 0.6 ? 'Light grey' : 'Grey';
  const hue =
    max === r
      ? ((g - b) / (max - min) + 6) % 6
      : max === g
        ? (b - r) / (max - min) + 2
        : (r - g) / (max - min) + 4;
  const warm = hue * 60;
  if (warm < 40 && l < 0.4) return 'Brown';
  if (warm < 25) return l > 0.65 ? 'Pink' : 'Ginger';
  if (warm < 50) return l > 0.7 ? 'Cream' : l < 0.4 ? 'Brown' : 'Tan';
  if (warm < 70) return 'Golden';
  return 'Coloured';
}

/** The coat chips of an animal: colour and a unique name (the name is the chip's key, so two tans become "Tan" and "Tan 2"). */
export const coatSwatches = (coats: string[]) =>
  coats.map((c, i) => {
    const n = coatName(c);
    const seen = coats.slice(0, i).filter((x) => coatName(x) === n).length;
    return { c, name: seen ? `${n} ${seen + 1}` : n };
  });
