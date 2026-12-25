'use client';
import { keepProblem } from '@/features/catalog/application/model-problem.utils';
import { LockSimpleIcon, LockSimpleOpenIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { creditLine, PH_CREDIT, type PhItem } from '@/features/polyhaven/domain/polyhaven.utils';
import {
  isHeavy,
  modelDetail,
  packOf,
  phPieceName,
  sourceOf,
  tagsOf,
} from '@/features/polyhaven/domain/polyhaven-piece.utils';
import {
  cleanName,
  cleanPiece,
  cleanText,
  lockedSize,
  MAX_MODEL_BYTES,
  MAX_PACK_TEXT,
  newKind,
  type CustomPiece,
  type PieceSource,
} from '@/features/catalog/domain/custom-catalog.utils';
import { optimiseSummary } from '@/features/catalog/domain/swap-piece-model.utils';
import type { ClothSpec } from '@/features/models/domain/cloth.model';
import ModelImportCloth from './model-import-cloth';
import SplitPartsOffer from './split-parts-offer';
import ModelImportLight from './model-import-light';
import { useLightForm } from '@/features/catalog/application/use-light-form';
import { sketchfabSourceOf } from '@/features/catalog/domain/piece-credits.utils';
import {
  creditLine as sketchfabLine,
  creditOf as sketchfabCreditOf,
  SKETCHFAB_CREDIT,
} from '@/features/models/domain/model-credits.utils';
import type { ModelStats, PickedModel } from '@/features/models/domain/model-finder.model';
import { useCustom } from '@/features/catalog/application/custom.store';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { uid } from '@/core/utils/uid.utils';
import PieceDialog from '@/core/components/ui/piece-dialog';
import { Step, toCm, toM } from '@/core/components/ui/step-field';
import {
  useModelSource,
  type Dims,
  type ModelSource,
} from '@/features/catalog/application/use-model-source';

const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
const fileSize = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${mb(n)} MB`;

/** The box to drop a model file on, or click to browse. */
function DropZone({ busy, onFile }: { busy: boolean; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`pi-drop${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <UploadSimpleIcon size={26} />
      <strong>{busy ? 'Reading the model...' : 'Choose a 3D model file'}</strong>
      <span>
        A .glb or .gltf file from your computer. Drop it here or click to browse. It is saved with
        your plan on your own Doshy server.
      </span>
      <input
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}

type FormProps = { m: ModelSource; lock: boolean; onLock: () => void };

/** The preview picture, name, sizes and the proportion lock. */
function ModelForm({ m, lock, onLock }: FormProps) {
  const { thumb, name, dims, busy } = m;
  const setDim = (key: keyof Dims, cm: number) => {
    const v = Math.max(0.01, toM(cm));
    m.setDims((d) => (lock ? lockedSize(d, key, v) : { ...d, [key]: v }));
  };
  return (
    <div className="pi-cols">
      <div className="pi-preview">
        {thumb ? (
          <img src={thumb} alt={`Preview of ${name || 'the model'}`} />
        ) : (
          <span className="field-note">{busy ? '' : 'No preview'}</span>
        )}
      </div>
      <div className="pi-form">
        <label className="field">
          <span className="label">Name</span>
          <input
            value={name}
            maxLength={40}
            onChange={(e) => m.setName(e.target.value)}
            placeholder="My piece"
          />
        </label>
        <div className="pb-grid">
          <Step
            label="Width"
            value={toCm(dims.w)}
            min={1}
            max={3000}
            onChange={(v) => setDim('w', v)}
          />
          <Step
            label="Depth"
            value={toCm(dims.d)}
            min={1}
            max={3000}
            onChange={(v) => setDim('d', v)}
          />
          <Step
            label="Height"
            value={toCm(dims.h)}
            min={1}
            max={3000}
            onChange={(v) => setDim('h', v)}
          />
        </div>
        <button type="button" className="pb-lock" aria-pressed={lock} onClick={onLock}>
          {lock ? <LockSimpleIcon size={14} /> : <LockSimpleOpenIcon size={14} />}
          {lock
            ? 'Keeping proportions: change one size and the others follow'
            : 'Free sizes: each side is set on its own'}
        </button>
        <p className="field-note">
          The model is shrunk or stretched to these sizes, centred, and put on the floor.
        </p>
      </div>
    </div>
  );
}

/** What the import form was opened with: a model downloaded from Poly Haven, or one the Sketchfab finder picked (already optimised; `stats` says what that did). */
export type ImportSource =
  | { kind: 'polyhaven'; item: PhItem; file: File }
  | {
      kind: 'sketchfab';
      file: File;
      name: string;
      source: PieceSource;
      credit: string;
      stats?: { before: ModelStats; after: ModelStats };
    };

/** The import form's input for a model the finder picked: the file is named after the model's uid, the credit sentence is rebuilt from its attribution. */
export const sketchfabImport = (m: PickedModel): ImportSource => ({
  kind: 'sketchfab',
  file: new File([m.glb], `${m.attribution.uid}.glb`, { type: 'model/gltf-binary' }),
  name: cleanName(m.attribution.name, 'Sketchfab model'),
  source: sketchfabSourceOf(m.attribution),
  credit: sketchfabLine(sketchfabCreditOf(m.attribution)),
  stats: { before: m.before, after: m.after },
});

/** The credit that stays with a Sketchfab model, what Sketchfab's terms ask the app to say, and what the optimiser did to it. */
function SketchfabNote({ s }: { s: Extract<ImportSource, { kind: 'sketchfab' }> }) {
  return (
    <>
      <p className="field-note">
        {s.credit} {SKETCHFAB_CREDIT}.
      </p>
      {s.stats && <p className="field-note">{optimiseSummary(s.stats.before, s.stats.after)}</p>}
    </>
  );
}

/**
 * "Import a 3D model": pick a .glb / .gltf from this computer, say how big it should be, name it, done.
 * The file is read right here in the browser and kept in this browser's storage; nothing is uploaded.
 * With `piece` it edits the name and size of a model piece imported earlier.
 */
export default function ModelImport({
  piece,
  source,
  makeLight,
  onClose,
}: {
  piece?: CustomPiece;
  source?: ImportSource;
  /** Open the editor with "This model is a light" already ticked (the My pieces card's "Make this a light"). */
  makeLight?: boolean;
  onClose: (placeKind?: string) => void;
}) {
  const m = useModelSource(piece);
  const { src, busy, err, big, name, dims, thumb } = m;
  const [lock, setLock] = useState(true);
  const [cloth, setCloth] = useState<ClothSpec | null>(piece?.cloth ?? null);
  const lf = useLightForm(piece, src?.tpl ?? null, makeLight);
  const { read, setName } = m;
  // a model from Poly Haven or Sketchfab goes through the same reading as a picked file; only the name is the source's own
  useEffect(() => {
    if (!source) return;
    const own = source.kind === 'polyhaven' ? phPieceName(source.item) : source.name;
    void read(source.file).then(() => setName(own));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the file the dialog was opened with
  }, [source]);

  const save = async () => {
    m.setErr(null);
    const store = useCustom.getState();
    if (piece) {
      const next = cleanPiece({
        ...piece,
        name,
        ...dims,
        ...(thumb ? { thumb } : {}),
        ...lf.fields(piece),
        cloth: cloth ?? undefined,
        wall:
          cloth || lf.light?.role === 'wall'
            ? true
            : piece.cloth || piece.light?.role === 'wall'
              ? undefined
              : piece.wall,
      });
      if (next) store.update(next);
      return onClose();
    }
    if (!src?.buf) return;
    const id = `m_${uid()}`;
    try {
      await getInjection<IModelStore>(MODELS_TYPES.ModelStore).put(
        id,
        { ext: src.ext, buf: src.buf },
        name,
      );
    } catch (e) {
      return m.setErr(keepProblem(e));
    }
    getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates).prime(id, src.tpl);
    m.own.current = null;
    const made = cleanPiece({
      kind: newKind(name),
      name,
      ...dims,
      model: { id, ext: src.ext, bytes: src.bytes },
      ...(thumb ? { thumb } : {}),
      ...(source?.kind === 'polyhaven'
        ? {
            source: sourceOf(source.item),
            pack: packOf(source.item, `m_${uid()}`, Date.now()),
            tags: tagsOf(source.item),
          }
        : source
          ? { source: source.source, tags: cleanText(name.toLowerCase(), MAX_PACK_TEXT) }
          : {}),
      ...(lf.light ? { ...lf.fields(), ...(lf.light.role === 'wall' ? { wall: true } : {}) } : {}),
      ...(cloth ? { wall: true, cloth } : {}),
      at: Date.now(),
    });
    if (!made) return m.setErr('Could not make a piece from this model.');
    store.add([made]);
    onClose(made.kind);
  };

  return (
    <PieceDialog
      title={
        piece
          ? 'Edit your model'
          : source?.kind === 'polyhaven'
            ? 'Import from Poly Haven'
            : source
              ? 'Import from Sketchfab'
              : 'Import a 3D model'
      }
      onClose={() => onClose()}
    >
      <div className="pi-body">
        {!src && !piece && !(source && !err && !big) && (
          <DropZone busy={busy} onFile={(f) => void m.read(f)} />
        )}
        {big && (
          <div className="pi-warn" role="alert">
            <p>{`That file is ${mb(big.size)} MB. Models can be at most ${mb(MAX_MODEL_BYTES)} MB: bigger ones make the dashboard slow, especially on a tablet or phone. A smaller export (fewer polygons, smaller textures) works much better.`}</p>
            <div className="pi-row">
              <button type="button" className="btn" onClick={() => m.setBig(null)}>
                Choose another
              </button>
            </div>
          </div>
        )}
        {err && (
          <p className="field-note warn" role="alert">
            {err}
          </p>
        )}
        {busy && (piece || src) && (
          <p className="field-note" role="status">
            Reading the model...
          </p>
        )}
        {(src || piece) && <ModelForm m={m} lock={lock} onLock={() => setLock((l) => !l)} />}
        {!piece && src && (
          <SplitPartsOffer
            tpl={src.tpl}
            onKeep={(glb) => {
              // the chosen parts are read like a picked file; the name the owner may already have typed stays
              const keepName = name;
              void read(
                new File([glb], `${keepName || 'model'}.glb`, { type: 'model/gltf-binary' }),
              ).then(() => setName(keepName));
            }}
          />
        )}
        {(src || piece) && (
          <ModelImportCloth
            value={cloth}
            onChange={(c) => {
              setCloth(c);
              if (c) lf.set(null, []); // a curtain is not a light
            }}
          />
        )}
        {(src || piece) && !cloth && (
          <ModelImportLight
            value={lf.light}
            glow={lf.glow}
            dims={dims}
            materials={lf.materials}
            onChange={lf.set}
          />
        )}
        {source?.kind === 'polyhaven' && src && (
          <p className="field-note">
            {creditLine(source.item)}. {PH_CREDIT}.
            {isHeavy(source.item) && ` ${modelDetail(source.item)?.text ?? ''}`}
          </p>
        )}
        {source?.kind === 'sketchfab' && src && <SketchfabNote s={source} />}
      </div>
      <footer className="pb-foot">
        <span className="field-note">{src ? `File ${fileSize(src.bytes)}` : ''}</span>
        <button type="button" className="btn" onClick={() => onClose()}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => void save()}
          disabled={busy || (!src && !piece)}
        >
          {piece ? 'Save changes' : 'Save and place it'}
        </button>
      </footer>
    </PieceDialog>
  );
}
