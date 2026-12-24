'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { listMaterials } from '@/features/models/domain/model-tint-apply.utils';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { textureThumb } from './texture-thumb.utils';

/** A material as the colour list shows it: its key, its own colour and a small picture of its texture when it has one. */
export type MaterialRow = { key: string; hex: string; thumb: string | null };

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
      const list = tpl
        ? listMaterials(tpl.root).map(({ key, hex, map }) => ({
            key,
            hex,
            thumb: map ? textureThumb(map) : null,
          }))
        : null;
      setRows({ id: modelId, list });
    });
    return () => {
      live = false;
      templates.release(modelId);
    };
  }, [modelId]);

  return rows && rows.id === modelId ? rows.list : null;
}
