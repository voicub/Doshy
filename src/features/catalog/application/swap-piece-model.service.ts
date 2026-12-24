import { cleanName, cleanPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { planSwap, swapProblem } from '@/features/catalog/domain/swap-piece-model.utils';
import { lightRoleOf } from '@/features/catalog/domain/light-model-role.utils';
import { sketchfabSourceOf } from '@/features/catalog/domain/piece-credits.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import {
  keepProblem,
  MODEL_READ_PROBLEM,
} from '@/features/catalog/application/model-problem.utils';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import type { PickedModel } from '@/features/models/domain/model-finder.model';
import { disposeTemplate, parseModel } from '@/features/models/domain/model-load.utils';
import { defaultGlowKeys } from '@/features/models/domain/light-glow.utils';
import { listGlowCandidates } from '@/features/models/domain/model-tint-apply.utils';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { useStore } from '@/features/plans/application/plans.store';
import { uid } from '@/core/utils/uid.utils';

const THUMB = { w: 256, h: 192 };

/**
 * Replaces a placed piece by a model the finder just downloaded: the model becomes a new piece in My pieces, sized to fit inside the
 * placed piece, and the item changes to it in one undo step (it keeps where it stands, its turn, level, height and link). The catalog
 * piece it replaced is never touched. Returns a sentence when nothing was replaced, null when it worked.
 */
export async function swapToModel(itemId: string, picked: PickedModel): Promise<string | null> {
  const item = useStore.getState().plan.items.find((i) => i.id === itemId);
  const def = item && CATALOG[item.kind];
  if (!item || !def) return 'That piece is not in the plan any more.';
  const blocked = swapProblem(item, def);
  if (blocked) return blocked;

  let tpl;
  try {
    tpl = await parseModel(picked.glb, 'glb');
  } catch {
    return MODEL_READ_PROBLEM;
  }
  const id = `m_${uid()}`;
  const swap = planSwap({
    item,
    def,
    native: tpl.size,
    model: { id, ext: 'glb', bytes: picked.glb.byteLength },
    name: cleanName(picked.attribution.name, 'Sketchfab model'),
    source: sketchfabSourceOf(picked.attribution),
    glow: lightRoleOf(def, item.kind)
      ? defaultGlowKeys(listGlowCandidates(tpl.root)) // a lamp: the shade and bulb materials glow from the start
      : undefined,
  });
  if ('problem' in swap) {
    disposeTemplate(tpl);
    return swap.problem;
  }
  const templates = getInjection<IModelTemplates>(MODELS_TYPES.ModelTemplates);
  try {
    await getInjection<IModelStore>(MODELS_TYPES.ModelStore).put(
      id,
      { ext: 'glb', buf: picked.glb },
      swap.piece.name,
    );
  } catch (e) {
    disposeTemplate(tpl);
    return keepProblem(e);
  }
  templates.prime(id, tpl);
  const thumb = await templates.renderThumb(tpl, swap.piece, THUMB).catch(() => undefined);
  useCustom.getState().add([(thumb && cleanPiece({ ...swap.piece, thumb })) || swap.piece]);
  // the piece may have been deleted while the model was being read: then it only stays in My pieces
  if (useStore.getState().plan.items.some((i) => i.id === itemId))
    useStore.getState().patch('item', itemId, swap.patch);
  return null;
}
