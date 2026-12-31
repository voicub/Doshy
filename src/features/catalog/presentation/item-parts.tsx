import { Fragment, useMemo } from 'react';
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import { isTurned, placementOf } from '@/features/catalog/domain/part-bake.utils';
import type { Knobs } from '@/core/lib/quality.store';
import type { Item } from '@/features/plans/domain/plan.model';
import FoliagePart from '@/features/vegetation/presentation/foliage-part';
import type { Fx, ItemFrame } from '@/features/devices/domain/item-frame.model';
import { partGeometry } from '@/features/catalog/domain/part-geometry.utils';
import {
  AWAY_OPACITY,
  GLASS_OPACITY,
  partMaterial,
} from '@/features/catalog/domain/part-materials.utils';
import { hintOf } from '@/features/polyhaven/domain/material-presets.utils';
import { canBake, planBake, type BakePlan } from '@/features/catalog/domain/part-merge.utils';
import { NO_SHADOW } from '@/features/scene3d/domain/point-shadow.utils';
import { batchable, fitsInstanceColour } from '@/features/scene3d/domain/batch-eligible.utils';
import type { BatchSpec } from '@/features/scene3d/domain/batch-registry.runtime';
import BatchedParts from '@/features/scene3d/presentation/batched-parts';
import { useBatch } from '@/features/scene3d/presentation/batch-scope';

const NO_BAKE: BakePlan = { baked: [], covered: [] };

/** A developer override: `localStorage['doshy.partBake'] = 'off'` keeps textured parts as their own meshes again (they are baked per material by default, src/features/catalog/domain/part-merge.utils.ts). Read once. */
const BAKE_TEXTURED = (() => {
  try {
    return typeof localStorage === 'undefined' || localStorage.getItem('doshy.partBake') !== 'off';
  } catch {
    return true; // storage blocked
  }
})();

type PartDraw = {
  geos: (BufferGeometry | null)[];
  mats: (Material | null)[];
  drawsParts: boolean;
  baked: BakePlan['baked'];
  covered: BakePlan['covered'];
};

/** The geometry, material and bake plan of an item's parts: one cached geometry and one shared material per distinct look (partGeometry.ts, partMaterials.ts); glow parts keep their own material, driven per piece. */
export function usePartDraw(
  def: Def,
  item: Item,
  knobs: Knobs,
  away: boolean,
  fx: Fx[],
  hasModel: boolean,
): PartDraw {
  const geos = useMemo(
    () =>
      def.parts.map((p, i) =>
        p.veg
          ? null
          : partGeometry(p, knobs.bevelSegments, knobs.textures > 0 && !p.glow && !p.glass, i),
      ),
    [def, knobs.bevelSegments, knobs.textures],
  );
  const hint = useMemo(() => hintOf(def.label, def.cat), [def]);
  const { rough, metal } = item.surface ?? {}; // the owner's Surface sliders: the parts that take the piece's colour
  const mats = useMemo(
    () =>
      def.parts.map((p) =>
        p.veg || p.glow
          ? null
          : partMaterial(p, p.m && item.color ? item.color : p.c, away, knobs, {
              hint,
              ...(p.m && (rough !== undefined || metal !== undefined)
                ? { surface: { rough, metal } }
                : {}),
            }),
      ),
    [def, item.color, away, knobs, hint, rough, metal],
  );
  // still parts that share a material are drawn as one mesh (src/features/catalog/domain/part-bake.utils.ts): a piece costs a draw call per material, not one per part
  const drawsParts = !hasModel && !def.car && !def.critter;
  const bake = useMemo(
    () =>
      drawsParts
        ? planBake(
            def.parts,
            def.parts.map(placementOf),
            geos,
            def.parts.map((p, i) =>
              p.detail && p.detail > knobs.detail
                ? null
                : canBake(mats[i], !fx[i], !BAKE_TEXTURED || isTurned(p))
                  ? mats[i]
                  : null,
            ),
            `${knobs.bevelSegments}|${knobs.textures > 0}`,
          )
        : NO_BAKE,
    [drawsParts, def, geos, mats, fx, knobs.detail, knobs.bevelSegments, knobs.textures],
  );
  return { geos, mats, drawsParts, baked: bake.baked, covered: bake.covered };
}

type PartsProps = {
  item: Item;
  def: Def;
  knobs: Knobs;
  away: boolean;
  emits: boolean;
  fx: Fx[];
  frame: ItemFrame;
  draw: PartDraw;
  /** The item may be drawn as members of the scene's batches: nobody picks it with the pointer and it rides nothing (src/features/scene3d/domain/batch-registry.runtime.ts). */
  batch?: boolean;
};

const NONE: ReadonlySet<number> = new Set();
const partMatrix = (p: Part): Matrix4 =>
  new Matrix4().compose(
    new Vector3(...p.p),
    new Quaternion().setFromEuler(new Euler(...(p.r ?? [0, 0, 0]))),
    p.shape === 'sph' ? new Vector3(1, p.s[1] / p.s[0], p.s[2] / p.s[0]) : new Vector3(1, 1, 1),
  );

type Batched = { specs: BatchSpec[]; baked: ReadonlySet<number>; parts: ReadonlySet<number> };
const NO_BATCH: Batched = { specs: [], baked: NONE, parts: NONE };

/** Every part of an item as meshes: the baked merges first, then each remaining part (plants, glow parts with their own material, animated parts hung from a pivot group). */
export function ItemParts({ item, def, knobs, away, emits, fx, frame, draw, batch }: PartsProps) {
  const { baked, covered, geos, mats } = draw;
  const distanceMaterial = emits ? NO_SHADOW : undefined;
  const scope = useBatch();
  // still, opaque, plain parts of a piece nobody picks join the scene's batches: one draw call per material for the whole plan, not one per part (docs/performance-runtime.md)
  const batched = useMemo<Batched>(() => {
    if (!batch || !scope || away || emits) return NO_BATCH;
    const { limits } = scope;
    const specs: BatchSpec[] = [];
    const bakedIn = new Set<number>();
    const partsIn = new Set<number>();
    baked.forEach((b, i) => {
      if (!batchable(b.material, b.geometry, limits)) return;
      specs.push({
        geometry: b.geometry,
        material: b.material,
        local: null,
        castShadow: true,
        receiveShadow: true,
        colour: fitsInstanceColour(b.material, limits),
      });
      bakedIn.add(i);
    });
    if (draw.drawsParts)
      def.parts.forEach((p, i) => {
        const g = geos[i];
        if (covered[i] || p.veg || (p.detail && p.detail > knobs.detail) || fx[i] || !g) return;
        const m = mats[i];
        if (!batchable(m ?? undefined, g, limits)) return;
        specs.push({
          geometry: g,
          material: m as Material,
          local: partMatrix(p),
          castShadow: !p.glass,
          receiveShadow: true,
          colour: fitsInstanceColour(m as Material, limits),
        });
        partsIn.add(i);
      });
    return { specs, baked: bakedIn, parts: partsIn };
  }, [
    batch,
    scope,
    away,
    emits,
    baked,
    covered,
    geos,
    mats,
    fx,
    def,
    knobs.detail,
    draw.drawsParts,
  ]);
  return (
    <>
      {batched.specs.length > 0 && <BatchedParts specs={batched.specs} />}
      {baked.map((b, i) =>
        batched.baked.has(i) ? null : (
          <mesh
            key={`baked${i}`}
            geometry={b.geometry}
            material={b.material}
            castShadow
            receiveShadow
            customDistanceMaterial={distanceMaterial}
          />
        ),
      )}
      {draw.drawsParts &&
        def.parts.map((p, i) => {
          if (covered[i] || batched.parts.has(i)) return null;
          if (p.veg)
            return (
              <FoliagePart
                key={i}
                species={p.veg.species}
                seed={(p.veg.seed ?? 0) + item.id.length + item.id.charCodeAt(item.id.length - 1)}
                size={p.s}
                position={[p.p[0], p.p[1] - p.s[1] / 2, p.p[2]]}
                tint={p.m && item.color ? item.color : undefined}
                castShadow={!away}
              />
            );
          if (p.detail && p.detail > knobs.detail) return null; // trims and small details only at the tiers that ask for them
          const f = fx[i];
          const mesh = (
            <mesh
              geometry={geos[i] ?? undefined}
              material={mats[i] ?? undefined}
              position={
                f
                  ? f.kind === 'sway'
                    ? [0, -p.s[1] / 2, 0]
                    : f.kind === 'spin' && f.pivot !== undefined
                      ? [0, p.p[1] - f.pivot, 0]
                      : [0, 0, 0]
                  : p.p
              }
              rotation={p.r}
              scale={p.shape === 'sph' ? [1, p.s[1] / p.s[0], p.s[2] / p.s[0]] : undefined}
              castShadow={!away && !p.glass}
              receiveShadow
              customDistanceMaterial={distanceMaterial}
            >
              {p.glow && (
                <meshStandardMaterial
                  ref={(m) => void (frame.glowMats.current[i] = m)}
                  color={p.m && item.color ? item.color : p.c}
                  emissive="#000000"
                  toneMapped={false}
                  roughness={0.8}
                  metalness={0}
                  transparent={away || !!p.glass}
                  opacity={away ? AWAY_OPACITY : p.glass ? GLASS_OPACITY : 1}
                  depthWrite={!away && !p.glass}
                />
              )}
            </mesh>
          );
          if (!f) return <Fragment key={i}>{mesh}</Fragment>;
          // animated parts hang from a pivot group: a spinner turns about its centre, a curtain pleat swings from its top edge, a desk leg stage slides up with the desktop
          const pivot: [number, number, number] =
            f.kind === 'sway'
              ? [p.p[0], p.p[1] + p.s[1] / 2, p.p[2]]
              : f.kind === 'rise'
                ? [p.p[0], f.y0 + f.k * frame.lift.current, p.p[2]]
                : f.pivot !== undefined
                  ? [p.p[0], f.pivot, p.p[2]]
                  : p.p;
          return (
            <group key={i} ref={(g) => void (frame.partRefs.current[i] = g)} position={pivot}>
              {mesh}
            </group>
          );
        })}
    </>
  );
}
