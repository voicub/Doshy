import { cleanPiece, type CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import {
  partPieceName,
  planPartPiece,
  replacePatch,
  sameParts,
} from '@/features/catalog/domain/split-piece.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import {
  keepProblem,
  MODEL_LOAD_PROBLEM,
  MODEL_READ_PROBLEM,
} from '@/features/catalog/application/model-problem.utils';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { disposeTemplate, parseModel } from '@/features/models/domain/model-load.utils';
import { materialKeys } from '@/features/models/domain/model-tint-apply.utils';
import type { PartsDetection, SplitMode } from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { uid } from '@/core/utils/uid.utils';

const THUMB = { w: 256, h: 192 };
/**
 * Parts are rebuilt at the High import detail (30k triangles, 2048 px). The optimiser only ever shrinks, so this keeps whatever the stored model has and never
 * makes it worse; the stored file does not depend on the quality tier.
 */
const DETAIL = 'high';

export const SPLIT_MISSING = 'The model file for this piece is not on this device any more.';
export const SPLIT_NONE = 'Choose at least one part.';
export const SPLIT_BUILD_PROBLEM =
  'The chosen parts could not be turned into a model. Try fewer parts, or another model.';

/** The splitting engine is a separate lazy chunk (it pulls in the exporter and the optimiser): no other screen downloads it. */
const engine = async () => {
  const [select, extract, detect] = await Promise.all([
    import('@/features/models/domain/model-parts-select.utils'),
    import('@/features/models/domain/model-parts-extract.utils'),
    import('@/features/models/domain/model-parts-detect.utils'),
  ]);
  return { ...select, ...extract, ...detect };
};

/**
 * The model to cut parts from: a fresh parse of the stored file, NOT the cached template, which a quality tier may have shrunk to 512 px pictures (Eco): cutting from that
 * would keep the small pictures for ever. The parts are found again on it (same file, same ids); when that does not agree the cached template is used.
 */
async function sourceFor(
  modelId: string,
  tpl: Template,
  detection: PartsDetection,
): Promise<{ tpl: Template; detection: PartsDetection; owned: boolean }> {
  try {
    const stored = await getInjection<IModelStore>(MODELS_TYPES.ModelStore).get(modelId);
    if (!stored) return { tpl, detection, owned: false };
    const fresh = await parseModel(stored.buf, stored.ext);
    const found = await (await engine()).detectParts(fresh.root);
    if (sameParts(found, detection)) return { tpl: fresh, detection: found, owned: true };
    disposeTemplate(fresh);
  } catch {
    // the cached template is still good enough to cut from
  }
  return { tpl, detection, owned: false };
}

const templates = () => getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);

/** The parsed model of a stored piece for the dialog (pair with `releaseSplit`); a sentence when it is gone or unreadable. */
export async function loadSplit(modelId: string): Promise<Template | string> {
  try {
    return (await templates().acquire(modelId)) ?? SPLIT_MISSING;
  } catch {
    return MODEL_LOAD_PROBLEM;
  }
}

export const releaseSplit = (modelId: string): void => templates().release(modelId);

export type SplitRun = {
  /** The piece whose model is split: its credits are copied, its size gives the scale. It is never changed. */
  piece: CustomPiece;
  /** The placed piece the dialog was opened from; with `replace` it becomes the new piece. */
  item?: Pick<Item, 'id'>;
  tpl: Template;
  detection: PartsDetection;
  selected: ReadonlySet<string>;
  mode: SplitMode;
  /** The name of the new piece (several get "(part 2)" ...); blank = the "(part)" name. */
  name?: string;
  /** Change the placed piece to the new one in one undo step. Only when exactly one piece is made. */
  replace?: boolean;
  onStep?: (fraction: number, label: string) => void;
};
export type SplitResult =
  { pieces: CustomPiece[]; replaced: boolean; problem?: undefined } | { problem: string };

type Built = { piece: CustomPiece; tpl: Template };

/**
 * Makes one new My pieces piece per group of chosen parts: each is rebuilt as its own optimised .glb, kept in the model store, and listed with the
 * source's credits and tags. All or nothing: when one fails, the models already kept are deleted and nothing is added. The original piece and its model
 * are never touched. Returns a sentence when nothing was made.
 */
export async function runSplit(run: SplitRun): Promise<SplitResult> {
  if (!run.piece.model) return { problem: SPLIT_MISSING };
  const src = await sourceFor(run.piece.model.id, run.tpl, run.detection);
  try {
    return await buildPieces(run, src);
  } finally {
    if (src.owned) disposeTemplate(src.tpl);
  }
}

async function buildPieces(
  run: SplitRun,
  src: { tpl: Template; detection: PartsDetection },
): Promise<SplitResult> {
  const { piece, tpl, detection } = { piece: run.piece, ...src };
  const { piecesFor, extractParts } = await engine();
  const lists = piecesFor(detection.parts, run.selected, run.mode);
  if (!lists.length) return { problem: SPLIT_NONE };
  const store = getInjection<IModelStore>(MODELS_TYPES.ModelStore);
  const base = run.name?.trim() || partPieceName(piece.name, 1);
  const built: Built[] = [];
  const kept: string[] = [];
  const undo = async () => {
    for (const b of built) disposeTemplate(b.tpl);
    await Promise.all(kept.map((id) => store.delete(id).catch(() => undefined)));
  };
  for (const [i, ids] of lists.entries()) {
    const step = (f: number, label: string) => run.onStep?.((i + f) / lists.length, label);
    let glb: ArrayBuffer;
    let parsed: Template;
    try {
      ({ glb } = await extractParts(tpl.root, detection, ids, DETAIL, step));
      parsed = await parseModel(glb, 'glb');
    } catch {
      await undo();
      return { problem: SPLIT_BUILD_PROBLEM };
    }
    const name = lists.length > 1 ? partPieceName(base, lists.length, i) : partPieceName(base, 1);
    const id = `m_${uid()}`;
    const made = planPartPiece({
      source: piece,
      name,
      nativeSize: parsed.size,
      templateSize: tpl.size,
      model: { id, ext: 'glb', bytes: glb.byteLength },
    });
    if (!made) {
      disposeTemplate(parsed);
      await undo();
      return { problem: MODEL_READ_PROBLEM };
    }
    try {
      await store.put(id, { ext: 'glb', buf: glb }, name);
    } catch (e) {
      disposeTemplate(parsed);
      await undo();
      return { problem: keepProblem(e) };
    }
    kept.push(id);
    step(1, `Made ${name}`);
    const thumb = await templates()
      .renderThumb(parsed, made, THUMB)
      .catch(() => undefined);
    built.push({ piece: (thumb && cleanPiece({ ...made, thumb })) || made, tpl: parsed });
  }
  for (const b of built) templates().prime(b.piece.model?.id ?? '', b.tpl);
  const pieces = built.map((b) => b.piece);
  useCustom.getState().add(pieces);
  return { pieces, replaced: replaceItem(run, built) };
}

/** Turns the placed piece into the single new one (one `patch` = one undo step). False when not asked, when several pieces were made, or when the piece is gone. */
function replaceItem(run: SplitRun, built: Built[]): boolean {
  const [only] = built;
  if (!run.replace || !run.item || built.length !== 1) return false;
  const { id } = run.item;
  const live = useStore.getState().plan.items.find((i) => i.id === id);
  if (!live) return false; // deleted while the parts were built: the piece stays in My pieces
  const keys = new Set(materialKeys(only.tpl.root).values());
  useStore.getState().patch('item', id, replacePatch(live, only.piece, { tint: keys, skin: keys }));
  return true;
}

/** Import mode: the chosen parts as one .glb for the import form (no piece, nothing stored). A sentence when it fails. */
export async function extractForImport(
  run: Pick<SplitRun, 'tpl' | 'detection' | 'selected' | 'onStep'>,
): Promise<ArrayBuffer | string> {
  const { piecesFor, extractParts } = await engine();
  const [ids] = piecesFor(run.detection.parts, run.selected, 'together');
  if (!ids?.length) return SPLIT_NONE;
  try {
    return (await extractParts(run.tpl.root, run.detection, ids, DETAIL, run.onStep)).glb;
  } catch {
    return SPLIT_BUILD_PROBLEM;
  }
}
