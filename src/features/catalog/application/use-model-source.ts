import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  cleanName,
  MAX_MODEL_BYTES,
  startSize,
  type CustomPiece,
} from '@/features/catalog/domain/custom-catalog.utils';
import { MODEL_LOAD_PROBLEM, MODEL_READ_PROBLEM } from './model-problem.utils';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { disposeTemplate, parseModel } from '@/features/models/domain/model-load.utils';
import type { Template } from '@/features/models/domain/model-template.model';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

const templates = () => getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);

export type Dims = { w: number; d: number; h: number };
type Source = { tpl: Template; ext: 'glb' | 'gltf'; buf: ArrayBuffer | null; bytes: number };

const THUMB = { w: 256, h: 192 };
const THUMB_DELAY_MS = 200;

export type ModelSource = {
  /** The parsed model (and the file it came from, when it was picked just now). */
  src: Source | null;
  /** Reading or parsing a file. */
  busy: boolean;
  err: string | null;
  setErr: (e: string | null) => void;
  /** A file that is over the size limit. */
  big: File | null;
  setBig: (f: File | null) => void;
  name: string;
  setName: (n: string) => void;
  dims: Dims;
  setDims: Dispatch<SetStateAction<Dims>>;
  thumb: string | undefined;
  /** A template parsed here that the cache has not taken over: freed if the dialog is cancelled. */
  own: MutableRefObject<Template | null>;
  /** Read a picked or dropped file. */
  read: (f: File) => Promise<void>;
};

/** The model being imported or edited: its file, name, size and preview picture. */
export function useModelSource(piece: CustomPiece | undefined): ModelSource {
  const [src, setSrc] = useState<Source | null>(null);
  const [busy, setBusy] = useState(!!piece);
  const [err, setErr] = useState<string | null>(null);
  const [big, setBig] = useState<File | null>(null);
  const [name, setName] = useState(piece?.name ?? '');
  const [dims, setDims] = useState<Dims>(
    piece ? { w: piece.w, d: piece.d, h: piece.h } : { w: 1, d: 1, h: 1 },
  );
  const [thumb, setThumb] = useState<string | undefined>(piece?.thumb);
  const own = useRef<Template | null>(null);

  useEffect(() => {
    const model = piece?.model;
    if (!model) return;
    const id = model.id;
    let live = true;
    void templates()
      .acquire(id)
      .then((tpl) => {
        if (!live) return;
        setBusy(false);
        if (tpl) setSrc({ tpl, ext: model.ext, buf: null, bytes: model.bytes });
        else
          setErr(
            'The model file for this piece is not on this device any more. You can still rename it.',
          );
      })
      .catch(() => {
        if (!live) return;
        setBusy(false);
        setErr(MODEL_LOAD_PROBLEM);
      });
    return () => {
      live = false;
      templates().release(id);
    };
  }, [piece]);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (own.current) disposeTemplate(own.current);
    };
  }, []);

  // the picture follows the size (a stretched model looks stretched), a moment after the last change
  useEffect(() => {
    if (!src) return;
    let live = true;
    const t = setTimeout(() => {
      templates()
        .renderThumb(src.tpl, dims, THUMB)
        .then(
          (picture) => live && setThumb(picture),
          () => live && setThumb(undefined),
        );
    }, THUMB_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [src, dims]);

  const read = async (f: File) => {
    setErr(null);
    const ext = /\.glb$/i.test(f.name) ? 'glb' : /\.gltf$/i.test(f.name) ? 'gltf' : null;
    if (!ext) return setErr('Please pick a .glb or .gltf file.');
    if (f.size > MAX_MODEL_BYTES) return setBig(f);
    setBig(null);
    setBusy(true);
    try {
      const buf = await f.arrayBuffer();
      const tpl = await parseModel(buf, ext);
      if (!mounted.current) return disposeTemplate(tpl); // the dialog closed while the file was being parsed
      if (own.current) disposeTemplate(own.current);
      own.current = tpl;
      setSrc({ tpl, ext, buf, bytes: f.size });
      setDims(startSize(tpl.size));
      setName(cleanName(f.name.replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ')));
    } catch (e) {
      setErr(MODEL_READ_PROBLEM);
    } finally {
      setBusy(false);
    }
  };

  return { src, busy, err, setErr, big, setBig, name, setName, dims, setDims, thumb, own, read };
}
