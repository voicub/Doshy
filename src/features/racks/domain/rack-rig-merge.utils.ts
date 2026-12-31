// The merge plan of a rack's equipment: which part of which piece goes into which merged mesh. Every part that looks the same (colour, roughness, metalness, glass or not)
// joins ONE mesh for the whole rack, so thirty pieces cost a handful of draw calls, not thirty times their parts. Pure data: the geometry is built from it by
// src/features/racks/presentation/rack-gear-bake.utils.ts. Parts that turn (fans) stay separate small meshes, up to MAX_SPINNERS, so they can be driven.
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { resolveLook, type PbrLevel } from '@/features/polyhaven/domain/material-presets.utils';
import { gearDefOf, localPose, type LocalPose } from './rack-geometry.utils';
import type { RigGear } from './rack-rig-gear.utils';
import type { RackSpec } from './rack.model';

/** The most turning parts a rack draws as meshes of their own (each is a draw call); the rest of its fans stand still, merged. */
export const MAX_SPINNERS = 24;
const AXES = ['x', 'y', 'z'] as const;

export type PartLook = { color: string; rough: number; metal: number; glass: boolean };
export type PartRef = { dev: number; part: number };
/** One merged mesh: the parts (in device order) that share a look. */
export type MergeGroup = { key: string; look: PartLook; parts: PartRef[] };
/** The turning parts of one piece that share an axis, a speed and a centre (the blades of one fan): ONE mesh on one pivot. `at` = the centre in the piece's own frame. */
export type Spinner = {
  dev: number;
  parts: number[];
  axis: 'x' | 'y' | 'z';
  rpm: number;
  at: [number, number, number];
};
export type MergePlan = {
  groups: MergeGroup[];
  spinners: Spinner[];
  /** The pose of every piece in the rack frame (null for a kind the catalog no longer knows). */
  poses: (LocalPose | null)[];
};
export type MergeOpts = {
  /** The tier's `detail` knob: parts flagged with a higher level are left out. */
  detail: 0 | 1 | 2;
  /** The tier's `textures` knob. */
  textures: 0 | 1 | 2;
  /** The tier's `pbr` knob: basic = the flat look (the plain roughness, no metal). Default: from `textures`. A rack never draws clearcoat or sheen: its merged meshes share one plain material per look. */
  pbr?: PbrLevel;
  /** Fans are meshes of their own that can turn (Balanced and up); false = they are drawn still, merged. */
  spin: boolean;
};

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** How a part looks, as the numbers its shared material is made from. */
export function lookOf(
  p: Pick<Part, 'c' | 'tex' | 'rough' | 'metal' | 'glass'>,
  textures: 0 | 1 | 2,
  pbr?: PbrLevel,
): PartLook {
  const level = pbr ?? (textures > 0 ? 'standard' : 'basic');
  const m = resolveLook(p, { pbr: level === 'basic' ? 'basic' : 'standard', textures });
  return { color: p.c.toLowerCase(), rough: r2(m.rough), metal: r2(m.metal), glass: !!p.glass };
}

export const lookKey = (l: PartLook): string =>
  `${l.glass ? 'g' : 'o'}|${l.color}|${l.rough}|${l.metal}`;

/** A part that turns about its own centre (a swinging flap is not one: it stays merged). */
export const isSpinner = (p: Pick<Part, 'spin'>): boolean => !!p.spin && p.spin.swing === undefined;

/** The pose of every piece in the rack frame (null for a kind the catalog no longer knows). */
export function posesOf(spec: RackSpec, gear: readonly RigGear[]): (LocalPose | null)[] {
  return gear.map((g) => {
    const def = gearDefOf(g.kind);
    return def ? localPose(spec, def, g.mount) : null;
  });
}

export function planRigMerge(spec: RackSpec, gear: readonly RigGear[], o: MergeOpts): MergePlan {
  const byKey = new Map<string, MergeGroup>();
  const turning = new Map<string, Spinner>();
  const poses = posesOf(spec, gear);
  gear.forEach((g, dev) => {
    const def = gearDefOf(g.kind);
    if (!def || !poses[dev]) return;
    def.parts.forEach((p, part) => {
      if (p.veg) return;
      if (p.detail && p.detail > o.detail) return; // trims and small details only at the tiers that ask for them
      const look = lookOf(p, o.textures, o.pbr);
      const key = lookKey(look);
      if (o.spin && p.spin && isSpinner(p)) {
        // the pivot is a point on the spin axis: how far along the axis a blade sits does not matter (the two blades of a fan sit a fraction of a millimetre apart in depth)
        const across = p.p.map((n, k) => (AXES[k] === p.spin?.axis ? 0 : n).toFixed(4)).join(',');
        const id = `${dev}|${p.spin.axis}|${p.spin.rpm}|${across}|${key}`;
        const same = turning.get(id);
        if (same) {
          same.parts.push(part);
          return;
        }
        if (turning.size < MAX_SPINNERS) {
          turning.set(id, { dev, parts: [part], axis: p.spin.axis, rpm: p.spin.rpm, at: p.p });
          return;
        }
      }
      const group = byKey.get(key) ?? { key, look, parts: [] };
      group.parts.push({ dev, part });
      byKey.set(key, group);
    });
  });
  // see-through meshes last: they are sorted after the opaque ones
  const groups = [...byKey.values()].sort((a, b) => Number(a.look.glass) - Number(b.look.glass));
  return { groups, spinners: [...turning.values()], poses };
}
