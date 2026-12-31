'use client';
import { useEffect, useState } from 'react';
import type { Object3D } from 'three';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { uvHealth } from '@/features/models/domain/model-skin-uv.utils';
import type { UvHealth } from '@/features/models/domain/skin-controls.utils';
import { listMaterials, materialKeys } from '@/features/models/domain/model-tint-apply.utils';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { textureThumb } from './texture-thumb.utils';

/**
 * A material as the colour, texture and surface lists show it: its key, its own colour, a small picture of its texture when it has one, whether the model's own UVs
 * can carry a new picture (`uv`: a material with no or degenerate UVs needs box mapping), and its own roughness and metalness factors (`rough`, `metal`; absent on a
 * material that has none, which the Surface sliders then skip).
 */
export type MaterialRow = {
  key: string;
  hex: string;
  thumb: string | null;
  uv: UvHealth;
  rough?: number;
  metal?: number;
};

function rowsOf(root: Object3D): MaterialRow[] {
  const health = uvHealth(root);
  const uvByKey = new Map<string, UvHealth>();
  for (const [material, key] of materialKeys(root)) uvByKey.set(key, health.get(material) ?? 'ok');
  return listMaterials(root).map(({ key, hex, map, rough, metal }) => ({
    key,
    hex,
    thumb: map ? textureThumb(map) : null,
    uv: uvByKey.get(key) ?? 'ok',
    rough,
    metal,
  }));
}

/**
 * The materials of a stored model, read from the template every placed copy already shares (`acquire` / `release`, so opening the list costs no
 * second parse). Null while it loads or when the model file is not on this device.
 */
export function useModelMaterials(modelId: string | undefined): MaterialRow[] | null {
  const [rows, setRows] = useState<{ id: string; list: MaterialRow[] | null } | null>(null);

  useEffect(() => {
    if (!modelId) return;
    let live = true;
    const templates = getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);
    void templates.acquire(modelId).then((tpl) => {
      if (!live) return;
      setRows({ id: modelId, list: tpl ? rowsOf(tpl.root) : null });
    });
    return () => {
      live = false;
      templates.release(modelId);
    };
  }, [modelId]);

  return rows && rows.id === modelId ? rows.list : null;
}
