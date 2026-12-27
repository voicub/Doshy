import {
  modelIdsOf,
  type BundleModel,
  type CustomPiece,
} from '@/features/catalog/domain/custom-catalog.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import { fromBase64, toBase64 } from '@/core/utils/base64.utils';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import {
  buildPack,
  base64Bytes,
  packFileName,
  packFileProblem,
  parsePack,
  type BuiltPack,
  type PackMeta,
  type PackResult,
} from '@/features/catalog/domain/piece-share.utils';
import type {
  ImportPlan,
  ModelState,
  PackGroup,
} from '@/features/catalog/domain/piece-share-merge.utils';
import { useStore } from '@/features/plans/application/plans.store';

// Resolved when used, never at import time: the model store module may load after this one.
const modelStore = () => getInjection<IModelStore>(MODELS_TYPES.ModelStore);

/** The browser side of furniture packs: read a file, store what an import decided, remove a pack, save one. The decisions themselves are pure (src/features/catalog/domain/piece-share*.utils.ts). */

/** Reads a pack file. The size is checked before the text is read, so a huge file is never loaded. */
export async function readPackFile(file: File): Promise<PackResult> {
  const problem = packFileProblem(file.size);
  if (problem) return { ok: false, reason: problem };
  return parsePack(await file.text());
}

/** For each model of a pack that is already stored on this device: the very same file, or a different one under that id. */
export async function modelStates(
  models: readonly BundleModel[],
): Promise<Map<string, ModelState>> {
  const out = new Map<string, ModelState>();
  for (const m of models) {
    const have = await modelStore().get(m.id);
    if (!have) continue;
    const same =
      have.ext === m.ext &&
      have.buf.byteLength === base64Bytes(m.b64) &&
      toBase64(have.buf) === m.b64;
    out.set(m.id, same ? 'same' : 'other');
  }
  return out;
}

/** What an import did: how many pieces went in, and the two ways to end it (see `applyImport`). */
export type Added = { count: number; undo: () => void; commit: () => void };

const stillUsed = (id: string) =>
  useCustom.getState().pieces.some((p) => modelIdsOf(p).includes(id));
const dropIfUnused = (id: string | undefined) => {
  if (id && !stillUsed(id))
    void modelStore()
      .delete(id)
      .catch(() => undefined);
};

/**
 * Stores an import plan. Model files go first (a piece must never point at a file that is not there), then the pieces. Throws a readable Error
 * and leaves nothing behind when a model cannot be kept. `undo` puts things back as they were; `commit` ends the chance to undo, which is when
 * the model files of pieces that were replaced are finally deleted.
 */
export async function applyImport(plan: ImportPlan): Promise<Added> {
  const written: string[] = [];
  try {
    for (const m of plan.models) {
      const name = [...plan.add, ...plan.replace].find((p) => modelIdsOf(p).includes(m.id))?.name;
      await modelStore().put(m.id, { ext: m.ext, buf: fromBase64(m.b64) }, name);
      written.push(m.id);
    }
  } catch (e) {
    for (const id of written)
      void modelStore()
        .delete(id)
        .catch(() => undefined);
    throw e; // the screen says in its own words that nothing was added
  }
  const store = useCustom.getState();
  const before = new Map<string, CustomPiece>(store.pieces.map((p) => [p.kind, p]));
  store.add(plan.add);
  for (const p of plan.replace) store.update(p);

  let open = true;
  const oldModels = plan.replace.flatMap((p) => {
    const was = before.get(p.kind);
    const keeps = modelIdsOf(p);
    return was ? modelIdsOf(was).filter((id) => !keeps.includes(id)) : [];
  });
  return {
    count: plan.add.length + plan.replace.length,
    undo: () => {
      if (!open) return;
      open = false;
      const s = useCustom.getState();
      for (const p of plan.add) s.remove(p.kind);
      for (const p of plan.replace) {
        const old = before.get(p.kind);
        if (old) s.update(old);
        const had = old ? modelIdsOf(old) : [];
        for (const id of modelIdsOf(p)) if (!had.includes(id)) dropIfUnused(id);
      }
    },
    commit: () => {
      if (!open) return;
      open = false;
      oldModels.forEach(dropIfUnused);
    },
  };
}

/** How many items in the plan on screen use these pieces (they turn into grey boxes when the pieces go). */
export function placedCount(kinds: readonly string[]): number {
  const set = new Set(kinds);
  return useStore.getState().plan.items.filter((i) => set.has(i.kind)).length;
}

/** Deletes every piece of a pack, and their model files once nothing else uses them (`remove` does both). */
export function removePack(group: PackGroup) {
  const store = useCustom.getState();
  for (const kind of group.kinds) store.remove(kind);
}

/** Makes the pack text for these pieces, reading their model files from storage. */
export async function makePack(meta: PackMeta, pieces: readonly CustomPiece[]): Promise<BuiltPack> {
  const models: BundleModel[] = [];
  for (const id of pieces.flatMap(modelIdsOf)) {
    if (models.some((m) => m.id === id)) continue;
    const stored = await modelStore().get(id);
    if (stored) models.push({ id, ext: stored.ext, b64: toBase64(stored.buf) });
  }
  return buildPack(meta, pieces, models, Date.now());
}

/** Hands the file to the browser as a download; returns its name. */
export function downloadPack(text: string, packName: string): string {
  const name = packFileName(packName);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return name;
}
