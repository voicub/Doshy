'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { kindLabel } from '@/features/catalog/domain/custom-catalog.utils';
import '@/features/catalog/application/custom.store'; // registers the user's pieces in CATALOG before any item draws
import { getInjection } from '@/core/di/container';
import { materialKeys, type GlowMaterial } from '@/features/models/domain/model-tint-apply.utils';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';
import type { ItemSkin } from '@/features/models/domain/model-skin.utils';
import { useModelTint } from './use-model-tint';
import '@/features/models/domain/models.module';
import { instanceOf } from '@/features/models/domain/model-load.utils';
import type { Object3D, Vector3 } from 'three';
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
  const copy = useMemo(() => (tpl ? instanceOf(tpl, far ? 'far' : 'near') : null), [tpl, far]); // a file with near and far groups keeps one level per copy
  const keys = useMemo(() => (tpl ? materialKeys(tpl.root) : null), [tpl]);
  const glow = useModelTint(copy, keys, tint, def.glow, lamp, skin); // the owner's colours and textures: private material clones for this copy only, none when it has neither; a model light's glowing materials (docs/models.md, Lights from models)
  const scale: [number, number, number] | null = tpl
    ? [
        def.w / Math.max(tpl.size.x, 1e-3),
        def.h / Math.max(tpl.size.y, 1e-3),
        def.d / Math.max(tpl.size.z, 1e-3),
      ]
    : null;
  const node =
    copy && scale ? (
      <group scale={scale}>
        <primitive object={copy} />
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
