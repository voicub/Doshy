'use client';
import { useLayoutEffect, useEffect, useMemo, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Mesh, type Material, type Object3D } from 'three';
import { useQuality } from '@/core/lib/quality.store';
import type { SkinTextures } from '@/features/models/domain/model-skin-apply.utils';
import type { ItemSkin } from '@/features/models/domain/model-skin.utils';
import type { ItemSurface } from '@/features/models/domain/model-surface.utils';
import { createTinter, type GlowMaterial } from '@/features/models/domain/model-tint-apply.utils';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';
import { acquireSkin, skinPlan } from '@/features/scene3d/application/skin-textures.runtime';
import { NO_SHADOW } from '@/features/scene3d/domain/point-shadow.utils';

const NO_GLOW: readonly GlowMaterial[] = [];
const NO_SKINS: ReadonlyMap<string, SkinTextures> = new Map();

/** The distinct references of a skin, as one string (a stable dependency: a repeat or turn drag changes the skin but not this). */
const refsOf = (skin: ItemSkin | undefined): string =>
  [...new Set(Object.values(skin?.materials ?? {}).map((m) => m.tex))].sort().join('\n');

/**
 * Paints one placed copy of an imported model with the owner's `Item.tint` and `Item.skin`. A copy with neither costs nothing (it keeps the model's shared materials);
 * a painted or skinned copy gets private clones of the materials it changes, made once and only rewritten afterwards (a drag in the colour picker or the repeat slider is a few
 * number writes per material, no new material, no new picture upload, no shader build), and freed when the tint and skin are cleared, the copy is replaced or the piece leaves.
 * The canvas draws on demand, so a change asks for a frame.
 *
 * The pictures of a skin come from the shared registry (src/features/scene3d/application/skin-textures.runtime.ts), asked for at the tier's size and given back when the
 * skin goes, the piece leaves or the tier's size changes (the new set is drawn once it arrived: the old one stays until then). A picture still loading, missing or
 * undecodable leaves the material's own pictures.
 *
 * A model light (`glow`: the keys of its glowing materials) also gets private clones of those materials, returned for the lamp's per frame glow to drive, and, when it
 * lights the room (`lamp`), none of its meshes cast a shadow into its own point light (the shade around the bulb would black out the room), like the catalog lamps.
 */
export function useModelTint(
  copy: Object3D | null,
  keys: Map<Material, string> | null,
  tint: ItemTint | undefined,
  glow?: readonly string[],
  lamp = false,
  skin?: ItemSkin,
  surface?: ItemSurface,
): readonly GlowMaterial[] {
  const invalidate = useThree((s) => s.invalidate);
  const painted = !!tint && (!!tint.all || Object.keys(tint.materials ?? {}).length > 0);
  const lit = !!glow?.length;
  const refs = refsOf(skin);
  const tier = useQuality((s) => s.tier);
  const { px, look, rough, normal } = skinPlan(tier);
  const [loaded, setLoaded] = useState<ReadonlyMap<string, SkinTextures>>(NO_SKINS);
  useEffect(() => {
    if (!refs) {
      setLoaded((prev) => (prev.size ? NO_SKINS : prev));
      return;
    }
    let live = true;
    const plan = { px, look, rough, normal };
    const release = refs
      .split('\n')
      .map((tex) =>
        acquireSkin(tex, plan, (t) => live && setLoaded((prev) => new Map(prev).set(tex, t))),
      );
    return () => {
      live = false;
      for (const r of release) r();
    };
  }, [refs, px, look, rough, normal]);
  const skinned = !!refs;
  const tweaked = !!surface;
  const tinter = useMemo(
    () =>
      copy && keys && (painted || lit || skinned || tweaked)
        ? createTinter(copy, keys, glow)
        : null,
    [copy, keys, painted, lit, skinned, tweaked, glow],
  );
  const [glowMats, setGlowMats] = useState<readonly GlowMaterial[]>(NO_GLOW);
  useLayoutEffect(
    () => () => {
      tinter?.dispose();
      invalidate();
    },
    [tinter, invalidate],
  );
  useLayoutEffect(() => {
    tinter?.set(tint, skin, loaded, surface);
    setGlowMats(tinter?.glow ?? NO_GLOW); // the glow clones exist once `set` ran, so the lamp learns of them here
    invalidate();
  }, [tinter, tint, skin, loaded, surface, invalidate]);
  useLayoutEffect(() => {
    if (!copy || !lamp) return;
    copy.traverse((o) => {
      if (o instanceof Mesh) o.customDistanceMaterial = NO_SHADOW;
    });
    return () =>
      copy.traverse((o) => {
        if (o instanceof Mesh) o.customDistanceMaterial = undefined;
      });
  }, [copy, lamp]);
  return glowMats;
}
