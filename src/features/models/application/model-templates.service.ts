import { inject, injectable } from 'inversify';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import type { Template, ThumbSize } from '@/features/models/domain/model-template.model';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { TIER_MODEL_BUDGET } from '@/features/models/domain/model-budget.utils';

const FREE_AFTER_MS = 1500; // a model nobody shows is freed this long after its last piece leaves the scene
const DEFAULT_THUMB: ThumbSize = { w: 192, h: 144 };

type Entry = {
  loading: Promise<Template | null>;
  refs: number;
  timer?: NodeJS.Timeout | number;
};

// three.js is loaded on first use (a dynamic import), so pages that only resolve the container (the phone dashboards) never download it.
const parser = () => import('@/features/models/domain/model-load.utils');
// the glass and metal rules import three too: loaded with the parser, never at the top of this file (which the phone dashboards and the guest shell reach through the container)
const settlers = () =>
  Promise.all([
    import('@/features/models/domain/model-glass.utils'),
    import('@/features/models/domain/model-metal.utils'),
  ]);

/**
 * One parsed template per stored model, shared by every placed copy: copies are clones that reuse its geometry and materials.
 * A template is loaded with the picture cap of the quality tier in force (`TIER_MODEL_BUDGET[tier].texturePx`, shrink only) and keeps it
 * until it is freed (1.5 s after its last piece leaves) or the page reloads; a tier change is picked up by the next load.
 */
@injectable()
export class ModelTemplatesService implements IModelTemplates {
  private readonly cache = new Map<string, Entry>();

  constructor(@inject(MODELS_TYPES.ModelStore) private readonly models: IModelStore) {}

  acquire(id: string): Promise<Template | null> {
    let e = this.cache.get(id);
    if (!e) {
      const loading = this.models
        .get(id)
        .then(async (m) => {
          if (!m) return null;
          const [load, [{ settleGlass }, { settleMetal }]] = await Promise.all([
            parser(),
            settlers(),
          ]);
          const tpl = await load.parseModel(m.buf, m.ext);
          const { useQuality, knobsOf } = await import('@/core/lib/quality.store'); // read late: the store needs a browser
          const { tier } = useQuality.getState();
          await load.shrinkTemplateTextures(tpl, TIER_MODEL_BUDGET[tier].texturePx);
          load.setTemplateAnisotropy(tpl, knobsOf(tier).anisotropy);
          settleGlass(tpl.root, knobsOf(tier).glassTransmission); // a refracting pane doubles every frame's draw calls: only the tiers that can pay keep it
          const k = knobsOf(tier);
          settleMetal(tpl.root, k.pbr !== 'basic' ? 'gain' : k.studioEnv ? 'plain' : 'cap'); // Eco has no environment for a metal to reflect (capped so it does not draw black); the painted sky tiers give metal and glass their specular gain
          return tpl;
        })
        .catch((err) => {
          console.warn(`housey: model ${id} could not be loaded`, err);
          return null;
        });
      e = { loading, refs: 0 };
      this.cache.set(id, e);
    }
    clearTimeout(e.timer);
    e.refs++;
    return e.loading;
  }

  release(id: string): void {
    const e = this.cache.get(id);
    if (e && --e.refs <= 0) this.scheduleFree(id, e);
  }

  prime(id: string, t: Template): void {
    const e: Entry = { loading: Promise.resolve<Template | null>(t), refs: 0 };
    this.cache.set(id, e);
    this.scheduleFree(id, e);
  }

  async renderThumb(
    t: Template,
    dims: { w: number; d: number; h: number },
    px: ThumbSize = DEFAULT_THUMB,
  ): Promise<string> {
    const { renderModelThumb } = await import('./model-thumb.utils');
    return renderModelThumb(t, dims, px);
  }

  private scheduleFree(id: string, e: Entry): void {
    e.timer = setTimeout(() => {
      this.cache.delete(id);
      void e.loading.then(async (t) => t && (await parser()).disposeTemplate(t));
    }, FREE_AFTER_MS);
  }
}
