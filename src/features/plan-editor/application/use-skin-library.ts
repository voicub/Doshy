'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import '@/features/models/domain/skin-library.module';
import { parseSkinRef } from '@/features/models/domain/model-skin.utils';
import { lookOf } from '@/features/models/domain/model-skin-looks.utils';
import type {
  ISkinLibrary,
  SkinResource,
} from '@/features/models/domain/skin-library.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { skinLookThumb } from './skin-look-thumb.utils';

/** The owner's stored textures. `idle` until the Textures section is opened: a plan that never opens it never asks the server. */
export type SkinLibraryState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  resources: SkinResource[];
  reload: () => void;
};

export function useSkinLibrary(enabled: boolean): SkinLibraryState {
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<{ round: number; list: SkinResource[] | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const library = getInjection<ISkinLibrary>(MODELS_TYPES.SkinLibrary);
    void library.list().then(
      (list) => live && setGot({ round, list }),
      () => live && setGot({ round, list: null }),
    );
    return () => {
      live = false;
    };
  }, [enabled, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  const resources = got?.list ?? [];
  if (!enabled) return { status: 'idle', resources, reload };
  if (!got || got.round !== round) return { status: 'loading', resources, reload };
  return { status: got.list ? 'ready' : 'error', resources, reload };
}

/** What a material's chosen texture looks like in the list: its name, a picture, the real size of one picture in metres where it has one, and whether it is gone. */
export type SkinSource = { name: string; url: string | null; scaleM?: number; missing: boolean };

/** What a stored material shows: its header name, real size, and its colour picture as a Blob address. `url` is null when the file is gone or unreadable. */
type MatPreview = { id: string; url: string | null; name: string; scaleM?: number };

/**
 * A stored material's preview once `active` (a tile scrolled into view, a row whose texture is listed). The Blob address is freed when the id changes, `active`
 * ends or the component goes. Null until read.
 */
export function useMatPreview(id: string | null, active: boolean): MatPreview | null {
  const [preview, setPreview] = useState<MatPreview | null>(null);
  useEffect(() => {
    if (!id || !active) return;
    let live = true;
    let url: string | null = null;
    void getInjection<ISkinLibrary>(MODELS_TYPES.SkinLibrary)
      .materialPreview(id)
      .then((p) => {
        if (!live) return;
        url = p ? URL.createObjectURL(p.colour) : null;
        setPreview({ id, url, name: p?.name ?? '', ...(p?.scaleM ? { scaleM: p.scaleM } : {}) });
      });
    return () => {
      live = false;
      if (url) {
        URL.revokeObjectURL(url);
        setPreview(null); // a later activation must not meet this revoked address while the next read is under way
      }
    };
  }, [id, active]);
  return active && preview && preview.id === id ? preview : null; // inactive: its address was revoked by the cleanup
}

/** One texture reference (`SkinMaterial.tex`) as a name and a picture. A missing stored picture is reported, never thrown. */
export function useSkinSource(
  tex: string | undefined,
  library: SkinLibraryState,
): SkinSource | null {
  const ref = useMemo(() => parseSkinRef(tex), [tex]);
  const listed = !!ref && library.resources.some((r) => r.id === ref.id);
  const known = library.status === 'ready';
  const shown = useMatPreview(ref?.type === 'mat' ? ref.id : null, listed);
  const lookUrl = useMemo(() => (ref?.type === 'look' ? skinLookThumb(ref.id) : null), [ref]);

  if (!ref) return null;
  if (ref.type === 'look') {
    const look = lookOf(ref.id);
    return { name: look?.label ?? 'Look', url: lookUrl, scaleM: look?.tileM, missing: false };
  }
  const res = library.resources.find((r) => r.id === ref.id);
  if (ref.type === 'mat')
    return {
      name: shown?.name || res?.name || 'Poly Haven texture',
      url: shown?.url ?? null,
      ...(shown?.scaleM ? { scaleM: shown.scaleM } : {}),
      missing: (known && !listed) || (!!shown && shown.url === null),
    };
  return {
    name: res?.name ?? (ref.type === 'photo' ? 'Floor photo' : 'My picture'),
    url: res?.url ?? null,
    missing: known && !res,
  };
}
