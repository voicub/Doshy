'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import {
  listGlowCandidates,
  type GlowCandidate,
} from '@/features/models/domain/model-tint-apply.utils';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/**
 * The materials of a stored model a light can make glow (the list the Light section shows as tick boxes), read from the template every placed copy already shares
 * (`acquire` / `release`: no second parse). Null while it loads or when the model file is not on this device.
 */
export function useGlowMaterials(modelId: string | undefined): GlowCandidate[] | null {
  const [rows, setRows] = useState<{ id: string; list: GlowCandidate[] | null } | null>(null);
  useEffect(() => {
    if (!modelId) return;
    let live = true;
    const templates = getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);
    void templates.acquire(modelId).then((tpl) => {
      if (live) setRows({ id: modelId, list: tpl ? listGlowCandidates(tpl.root) : null });
    });
    return () => {
      live = false;
      templates.release(modelId);
    };
  }, [modelId]);
  return rows && rows.id === modelId ? rows.list : null;
}
