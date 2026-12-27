import { inject, injectable } from 'inversify';
import { modelIdsOf, type CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';
import type { FitProposal } from '@/features/models/domain/model-fit.utils';
import type { IModelReoptimise } from '@/features/models/domain/model-reoptimise.service.interface';
import type { IModelStats } from '@/features/models/domain/model-stats.service.interface';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { uid } from '@/core/utils/uid.utils';

const GONE = 'That piece is not in My pieces any more.';
const NO_ORIGINAL =
  'The original model file is not on this device, so it cannot be optimised or restored. Import the model again.';

/**
 * Re-optimises the model of a custom piece and restores it (docs/models.md, "Fit to budget and Optimise my home"). The optimiser (three.js) and the custom piece store are
 * loaded when first used, so binding this service costs the first page load nothing.
 */
@injectable()
export class ModelReoptimiseService implements IModelReoptimise {
  constructor(
    @inject(MODELS_TYPES.ModelStore) private readonly models: IModelStore,
    @inject(MODELS_TYPES.Stats) private readonly stats: IModelStats,
  ) {}

  private async custom() {
    // dynamic on purpose: custom.store resolves the container when it loads and itself imports models.module, which binds this class (an import cycle)
    return (await import('@/features/catalog/application/custom.store')).useCustom;
  }

  /** The files `kind` leaves behind go when no other piece draws or restores from them, and what is remembered about them goes in any case. */
  private async release(ids: readonly string[], others: readonly CustomPiece[], keep: string) {
    for (const id of ids) {
      this.stats.forget(id);
      if (id !== keep && !others.some((p) => modelIdsOf(p).includes(id)))
        await this.models.delete(id).catch(() => undefined);
    }
  }

  async apply(
    proposal: Pick<FitProposal, 'kind' | 'preset'>,
    onStep?: (fraction: number, label: string) => void,
  ): Promise<{ before: ModelStats; after: ModelStats }> {
    const useCustom = await this.custom();
    const piece = useCustom.getState().pieces.find((p) => p.kind === proposal.kind);
    if (!piece?.model) throw new Error(GONE);
    const from = piece.optimise?.from ?? piece.model.id;
    const source = await this.models.get(from);
    if (!source) throw new Error(NO_ORIGINAL);
    if (source.ext !== 'glb') throw new Error('Only a single .glb model can be optimised here.');

    // dynamic on purpose: the optimiser pulls in three.js, which the first-load bundle must not carry
    const { optimiseModelFile } = await import('@/features/models/domain/model-optimise.utils');
    const out = await optimiseModelFile(source.buf, proposal.preset, onStep);
    if (out.glb.byteLength > MAX_RESOURCE_BYTES)
      throw new Error(
        `Even after shrinking, this model is ${Math.round(out.glb.byteLength / 1024 / 1024)} MB and Doshy keeps models up to ${MAX_RESOURCE_BYTES / 1024 / 1024} MB.`,
      );
    const id = `m_${uid()}`;
    await this.models.put(id, { ext: 'glb', buf: out.glb }, piece.name);

    // the piece may have been changed or removed while the model was being prepared: then the new file is not wanted
    const now = useCustom.getState().pieces.find((p) => p.kind === proposal.kind);
    if (!now?.model || (now.optimise?.from ?? now.model.id) !== from) {
      await this.models.delete(id).catch(() => undefined);
      throw new Error(GONE);
    }
    const before = now.model.id;
    useCustom.getState().update({
      ...now,
      model: { id, ext: 'glb', bytes: out.glb.byteLength },
      optimise: { preset: proposal.preset, from },
    });
    // the earlier optimised file (never the original) goes once nothing uses it
    await this.release([before, id], useCustom.getState().pieces, from);
    return { before: out.before, after: out.after };
  }

  async restore(kind: string): Promise<void> {
    const useCustom = await this.custom();
    const piece = useCustom.getState().pieces.find((p) => p.kind === kind);
    if (!piece?.model || !piece.optimise) return;
    const { from } = piece.optimise;
    const original = await this.models.get(from);
    if (!original) throw new Error(NO_ORIGINAL);
    const { optimise: _optimised, ...plain } = piece;
    useCustom.getState().update({
      ...plain,
      model: { id: from, ext: original.ext, bytes: original.buf.byteLength },
    });
    await this.release([piece.model.id], useCustom.getState().pieces, from);
  }
}
