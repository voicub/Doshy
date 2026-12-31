'use client';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { kindLabel } from '@/features/catalog/domain/custom-catalog.utils';
import '@/features/catalog/application/custom.store'; // registers the user's pieces in CATALOG before any item draws
import { getInjection } from '@/core/di/container';
import { materialKeys, type GlowMaterial } from '@/features/models/domain/model-tint-apply.utils';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';
import type { ItemSkin } from '@/features/models/domain/model-skin.utils';
import type { ItemSurface } from '@/features/models/domain/model-surface.utils';
import { useModelTint } from './use-model-tint';
import BatchedModel from './batched-model';
import { useBatch } from './batch-scope';
import '@/features/models/domain/models.module';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import { Vector3, type Object3D } from 'three';
import { registerLod } from '@/features/scene3d/domain/model-lod.runtime';
import type { Template } from '@/features/models/domain/model-template.model';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { TIER_MODEL_BUDGET } from '@/features/models/domain/model-budget.utils';
import { useQuality } from '@/core/lib/quality.store';

/**
 * What an item shows for a custom piece that is not plain shapes: the imported 3D model once it has loaded (every placed copy shares
 * one parsed model; geometries and textures are freed when the last copy goes), or nothing while it loads, so the stand-in box shows.
 * `missing` is a short notice when the piece or its model file is not on this device.
 */
export function useModelNode(
  def: Def,
  kind: string,
  tint?: ItemTint,
  /** The piece lights the room (a lamp linked to a light): its meshes cast no shadow into its own point light. */
  lamp = false,
  /** The owner's textures for this copy's materials (`Item.skin`): drawn over the model's own pictures, private to this copy. */
  skin?: ItemSkin,
  /** The copy may draw as members of the scene's batches: nobody picks it with the pointer, it is no curtain, light or desk's rider (it is batched only while it also has no tint, skin or glow of its own). */
  batch = false,
  /** How glossy and metallic the owner made this copy's materials (`Item.surface`): written into the copy's private clones. */
  surface?: ItemSurface,
): {
  node: ReactNode;
  missing: string | null;
  copy: Object3D | null;
  size: Vector3 | null;
  /** The copy's own glowing materials (a model light): the item's per frame glow writes the light's colour and level into them. */
  glow: readonly GlowMaterial[];
} {
  const id = def.model?.id;
  const [loaded, setLoaded] = useState<{ id: string; tpl: Template | null } | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    const templates = getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);
    void templates.acquire(id).then((tpl) => live && setLoaded({ id, tpl }));
    return () => {
      live = false;
      templates.release(id);
    };
  }, [id]);

  const tpl = loaded && loaded.id === id ? loaded.tpl : null;
  const far = useQuality((s) => TIER_MODEL_BUDGET[s.tier].far); // a boolean, so tiers that agree do not rebuild the copy
  const copy = useMemo(() => (tpl ? instanceOf(tpl, far ? 'far' : undefined) : null), [tpl, far]); // Eco and Light keep only the far level; the others keep both and the level of detail driver shows one by the piece's size on the screen
  const keys = useMemo(() => (tpl ? materialKeys(tpl.root) : null), [tpl]);
  useLayoutEffect(() => {
    if (!copy || !tpl || !id) return;
    return registerLod({
      modelId: id,
      root: copy,
      near: copy.getObjectByName('near') ?? null,
      far: copy.getObjectByName('far') ?? null,
      center: new Vector3(0, tpl.size.y / 2, 0),
      radius: tpl.size.length() / 2,
    });
  }, [copy, tpl, id]);
  const glow = useModelTint(copy, keys, tint, def.glow, lamp, skin, surface); // the owner's colours, textures and surface: private material clones for this copy only, none when it has none of them; a model light's glowing materials (docs/models.md, Lights from models)
  const scale: [number, number, number] | null = tpl
    ? [
        def.w / Math.max(tpl.size.x, 1e-3),
        def.h / Math.max(tpl.size.y, 1e-3),
        def.d / Math.max(tpl.size.z, 1e-3),
      ]
    : null;
  const scope = useBatch();
  const shared = batch && !!scope && !lamp && !tint && !skin && !surface && !def.glow?.length; // a painted or glowing copy has materials of its own
  const node =
    copy && scale ? (
      <group scale={scale}>
        <primitive object={copy} />
        {shared && <BatchedModel copy={copy} />}
      </group>
    ) : null;

  const name = kindLabel(kind);
  const missing = def.model?.missing
    ? `Missing: ${name}\nImport it in My pieces`
    : loaded && loaded.id === id && !loaded.tpl
      ? `Model file for ${def.label}\nnot found on this device`
      : null;
  return { node, missing, copy, size: tpl?.size ?? null, glow };
}
