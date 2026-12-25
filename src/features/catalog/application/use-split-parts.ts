import { useEffect, useMemo, useRef, useState } from 'react';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { partPieceName, splitLimits } from '@/features/catalog/domain/split-piece.utils';
import {
  extractForImport,
  loadSplit,
  releaseSplit,
  runSplit,
  SPLIT_MISSING,
  type SplitResult,
} from '@/features/catalog/application/split-piece.service';
import {
  groupParts,
  invert,
  piecesFor,
  selectOnly,
  selectSimilar,
} from '@/features/models/domain/model-parts-select.utils';
import type {
  ModelPart,
  PartsDetection,
  SplitMode,
} from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';
import type { Item } from '@/features/plans/domain/plan.model';

export type SplitPhase = 'loading' | 'detecting' | 'ready' | 'failed';

export const SPLIT_DETECT_PROBLEM =
  'Looking for parts did not work on this model. You can still use it whole.';

export type SplitSource =
  /** My pieces and the inspector: the model of a stored piece, split into new pieces. */
  | { mode: 'piece'; piece: CustomPiece; item?: Item }
  /** The import form: a template parsed there, the chosen parts come back as a .glb. */
  | { mode: 'import'; tpl: Template; detection?: PartsDetection };

const empty: ReadonlySet<string> = new Set();

export type SplitRow = { group: string; parts: ModelPart[]; count: number };

/** What the Split parts dialog reads and calls. */
export type SplitState = {
  tpl: Template | null;
  phase: SplitPhase;
  problem: string | null;
  /** Detection progress, 0 to 1. */
  progress: number;
  detection: PartsDetection | null;
  parts: ModelPart[];
  /** The list rows: one per part, or one per group of identical parts. */
  rows: SplitRow[];
  selected: ReadonlySet<string>;
  /** Tick or untick these parts (all ticked: untick them). */
  toggle: (ids: readonly string[]) => void;
  only: (id: string) => void;
  all: () => void;
  none: () => void;
  invert: () => void;
  similar: () => void;
  canSimilar: boolean;
  /** The part the owner is on (hovered or focused row, or tapped in the preview). */
  focus: string | null;
  setFocus: (id: string | null) => void;
  grouped: boolean;
  setGrouped: (on: boolean) => void;
  separate: boolean;
  setSeparate: (on: boolean) => void;
  merge: boolean;
  setMerge: (on: boolean) => void;
  name: string;
  setName: (n: string) => void;
  mode: SplitMode;
  /** How many pieces the choice makes. */
  pieceCount: number;
  triangles: number;
  limits: string[];
  busy: { f: number; label: string } | null;
  result: SplitResult | null;
  save: (replace: boolean) => Promise<void>;
  keep: () => Promise<ArrayBuffer | string>;
  cancel: () => void;
};

/** Loads the model, looks for its parts (cancelable) and holds the owner's choices of the Split parts dialog. */
export function useSplitParts(src: SplitSource) {
  const modelId = src.mode === 'piece' ? src.piece.model?.id : undefined;
  const [tpl, setTpl] = useState<Template | null>(src.mode === 'import' ? src.tpl : null);
  const given = src.mode === 'import' ? src.detection : undefined; // the import form already looked for the parts
  const [phase, setPhase] = useState<SplitPhase>(
    given ? 'ready' : src.mode === 'import' ? 'detecting' : 'loading',
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [detection, setDetection] = useState<PartsDetection | null>(given ?? null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    given ? new Set(given.parts.map((p) => p.id)) : empty,
  );
  const [focus, setFocus] = useState<string | null>(null);
  const [grouped, setGrouped] = useState(false);
  const [separate, setSeparate] = useState(false);
  const [merge, setMerge] = useState(true);
  const [name, setName] = useState(src.mode === 'piece' ? partPieceName(src.piece.name, 1) : '');
  const [busy, setBusy] = useState<{ f: number; label: string } | null>(null);
  const [result, setResult] = useState<SplitResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  const importAll = src.mode === 'import';

  useEffect(() => {
    if (src.mode === 'import') return;
    const fail = (text: string) => {
      setProblem(text);
      setPhase('failed');
    };
    if (!modelId) return fail(SPLIT_MISSING);
    let live = true;
    void loadSplit(modelId).then((t) => {
      if (!live) return;
      if (typeof t === 'string') fail(t);
      else setTpl(t);
    });
    return () => {
      live = false;
      releaseSplit(modelId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per model
  }, [modelId]);

  useEffect(() => {
    if (!tpl || given) return;
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase('detecting');
    void import('@/features/models/domain/model-parts-detect.utils')
      .then(({ detectParts }) =>
        detectParts(tpl.root, { signal: ctl.signal, onProgress: setProgress }),
      )
      .then((d) => {
        if (ctl.signal.aborted) return;
        setDetection(d);
        if (importAll) setSelected(new Set(d.parts.map((p) => p.id)));
        setPhase('ready');
      })
      .catch(() => {
        if (ctl.signal.aborted) return;
        setProblem(SPLIT_DETECT_PROBLEM);
        setPhase('failed');
      });
    return () => ctl.abort();
  }, [tpl, importAll, given]);

  const parts: ModelPart[] = useMemo(() => detection?.parts ?? [], [detection]);
  const rows = useMemo(
    () => (grouped ? groupParts(parts) : parts.map((p) => ({ group: p.id, parts: [p], count: 1 }))),
    [parts, grouped],
  );
  const mode: SplitMode = !separate ? 'together' : merge ? 'groups' : 'each';
  const pieceCount = useMemo(
    () => piecesFor(parts, selected, mode).length,
    [parts, selected, mode],
  );
  const triangles = useMemo(
    () => parts.reduce((n, p) => n + (selected.has(p.id) ? p.triangles : 0), 0),
    [parts, selected],
  );
  const limits = useMemo(() => (tpl ? splitLimits(tpl.root) : []), [tpl]);

  const toggle = (ids: readonly string[]) =>
    setSelected((cur) => {
      const next = new Set(cur);
      const all = ids.every((id) => cur.has(id));
      for (const id of ids)
        if (all) next.delete(id);
        else next.add(id);
      return next;
    });
  // "Select similar" starts from the part the owner is on, else from the first chosen one
  const target = focus ?? [...selected][0] ?? parts[0]?.id;
  const targetGroup = parts.find((p) => p.id === target)?.group;

  /** Makes the new pieces; `replace` turns the placed piece into the (single) new one. */
  const save = async (replace: boolean) => {
    if (src.mode !== 'piece' || !tpl || !detection) return;
    setBusy({ f: 0, label: 'Starting' });
    try {
      setResult(
        await runSplit({
          piece: src.piece,
          item: src.item,
          tpl,
          detection,
          selected,
          mode,
          name,
          replace,
          onStep: (f, label) => setBusy({ f, label }),
        }),
      );
    } finally {
      setBusy(null);
    }
  };

  /** Import mode: the chosen parts as one .glb, or a sentence. */
  const keep = async (): Promise<ArrayBuffer | string> => {
    if (src.mode !== 'import' || !tpl || !detection) return '';
    setBusy({ f: 0, label: 'Building the model' });
    try {
      return await extractForImport({
        tpl,
        detection,
        selected,
        onStep: (f, label) => setBusy({ f, label }),
      });
    } finally {
      setBusy(null);
    }
  };

  const state: SplitState = {
    tpl,
    phase,
    problem,
    progress,
    detection,
    parts,
    rows,
    selected,
    toggle,
    only: (id: string) => setSelected(selectOnly(parts, id)),
    all: () => setSelected(new Set(parts.map((p) => p.id))),
    none: () => setSelected(empty),
    invert: () => setSelected((cur) => invert(parts, cur)),
    similar: () => target && setSelected(selectSimilar(parts, target)),
    canSimilar: parts.some((p) => p.id !== target && p.group === targetGroup),
    focus,
    setFocus,
    grouped,
    setGrouped,
    separate,
    setSeparate,
    merge,
    setMerge,
    name,
    setName,
    mode,
    pieceCount,
    triangles,
    limits,
    busy,
    result,
    save,
    keep,
    cancel: () => abort.current?.abort(),
  };
  return state;
}
