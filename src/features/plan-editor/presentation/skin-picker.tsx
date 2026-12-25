'use client';
import { useId, useState, type ChangeEvent } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { SKIN_IMAGE, skinRef } from '@/features/models/domain/model-skin.utils';
import '@/features/models/domain/skin-library.module';
import type { ISkinLibrary } from '@/features/models/domain/skin-library.service.interface';
import type { LibraryEntry } from '@/features/models/domain/skin-library.utils';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { MaterialBrowse } from '@/features/polyhaven/presentation/polyhaven-lazy';
import type { SkinLibraryState } from '@/features/plan-editor/application/use-skin-library';
import SkinLibrary from './skin-library';

const MISSING_FILE = 'That texture is no longer on this server. Choose another one.';

type Props = {
  library: SkinLibraryState;
  /** The texture the material wears now, or undefined for the model's own look. */
  current?: string;
  /** Start with the library open (the "Choose another" action of a missing texture). */
  startOpen?: boolean;
  /** Back to the model's own look. */
  onOriginal: () => void;
  /** A texture was chosen; `scaleM` is the real size of one picture where the source knows it (a Poly Haven header). */
  onUse: (tex: string, scaleM?: number) => void;
};

/** The chooser of one material: Original, From the library, Upload a picture. Problems are said in plain words under the buttons; nothing here throws. */
export default function SkinPicker({ library, current, startOpen, onOriginal, onUse }: Props) {
  const [open, setOpen] = useState(!!startOpen);
  const [browse, setBrowse] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fileId = useId();

  const choose = (tex: string, scaleM?: number) => {
    setProblem(null);
    setOpen(false);
    onUse(tex, scaleM);
  };

  const pick = async (e: LibraryEntry) => {
    if (e.group !== 'mat') return choose(e.ref);
    // a Poly Haven texture says how big one picture is in real life in its file header
    const preview = await getInjection<ISkinLibrary>(MODELS_TYPES.SkinLibrary).materialPreview(
      e.id,
    );
    if (!preview) {
      setProblem(MISSING_FILE);
      return library.reload();
    }
    choose(e.ref, preview.scaleM);
  };

  const upload = async (ev: ChangeEvent<HTMLInputElement>) => {
    const input = ev.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!file) return;
    setBusy(true);
    setProblem(null);
    const r = await getInjection<ISkinLibrary>(MODELS_TYPES.SkinLibrary).upload(file);
    setBusy(false);
    if (!r.ok) return setProblem(r.message);
    library.reload();
    choose(skinRef('img', r.id));
  };

  return (
    <div className="tx-editor">
      <div className="tx-actions" role="group" aria-label="Where the texture comes from">
        <button
          type="button"
          className="btn tx-btn"
          aria-pressed={!current}
          onClick={() => {
            setOpen(false);
            onOriginal();
          }}
        >
          Original
        </button>
        <button
          type="button"
          className="btn tx-btn"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          From the library
        </button>
        <input
          id={fileId}
          className="tx-file"
          type="file"
          accept={SKIN_IMAGE.mimes.join(',')}
          disabled={busy}
          onChange={(e) => void upload(e)}
        />
        <label htmlFor={fileId} className="btn">
          {busy ? 'Saving...' : 'Upload a picture'}
        </label>
      </div>
      {problem && (
        <p className="tx-error" role="alert">
          {problem}
        </p>
      )}
      {open && (
        <SkinLibrary
          library={library}
          current={current}
          onPick={(e) => void pick(e)}
          onBrowse={() => setBrowse(true)}
        />
      )}
      {browse && (
        <MaterialBrowse
          use="model"
          onClose={() => setBrowse(false)}
          onUse={(ref) => {
            library.reload();
            choose(skinRef('mat', ref.resourceId), ref.scaleM);
          }}
        />
      )}
    </div>
  );
}
