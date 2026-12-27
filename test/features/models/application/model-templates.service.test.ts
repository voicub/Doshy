import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelTemplatesService } from '@/features/models/application/model-templates.service';
import {
  disposeTemplate,
  parseModel,
  shrinkTemplateTextures,
} from '@/features/models/domain/model-load.utils';
import { TIER_MODEL_BUDGET } from '@/features/models/domain/model-budget.utils';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeStoredModel } from '@test/features/models/domain/stored-model.fixture';
import { makeTemplate } from '@test/features/models/domain/template.fixture';

const tier = vi.hoisted(() => ({ now: 'medium' }));
// the quality store persists to localStorage, which a Node test does not have
vi.mock('@/core/lib/quality.store', () => ({
  useQuality: { getState: () => ({ tier: tier.now }) },
  knobsOf: () => ({ glassTransmission: true, anisotropy: 4 }),
}));
// three.js parsing needs a browser; the cache around it is what is tested here
vi.mock('@/features/models/domain/model-load.utils', () => ({
  parseModel: vi.fn(),
  disposeTemplate: vi.fn(),
  shrinkTemplateTextures: vi.fn(async () => undefined),
  setTemplateAnisotropy: vi.fn(() => 0),
}));
vi.mock('@/features/models/domain/model-glass.utils', () => ({ settleGlass: vi.fn(() => 0) }));

const FREE_AFTER_MS = 1500;

function setup() {
  const models = new FakeModelStore();
  return { models, templates: new ModelTemplatesService(models) };
}

describe('ModelTemplatesService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(parseModel)
      .mockReset()
      .mockImplementation(async () => makeTemplate());
    vi.mocked(disposeTemplate).mockReset();
    vi.mocked(shrinkTemplateTextures).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('parses a stored model once however many pieces show it', async () => {
    const { models, templates } = setup();
    models.files.set('m_1', makeStoredModel());

    const [a, b] = await Promise.all([templates.acquire('m_1'), templates.acquire('m_1')]);

    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(parseModel).toHaveBeenCalledTimes(1);
    expect(models.callsTo('get')).toHaveLength(1);
  });

  it('is null for a model this device does not have, and for a file that cannot be read', async () => {
    const { models, templates } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(await templates.acquire('missing')).toBeNull();

    models.files.set('broken', makeStoredModel());
    vi.mocked(parseModel).mockRejectedValueOnce(new Error('not a model'));
    expect(await templates.acquire('broken')).toBeNull();
    warn.mockRestore();
  });

  it('frees a model a moment after its last piece leaves, and parses it again when one comes back later', async () => {
    const { models, templates } = setup();
    models.files.set('m_1', makeStoredModel());
    const first = await templates.acquire('m_1');
    await templates.acquire('m_1');

    templates.release('m_1');
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS * 2);
    expect(disposeTemplate).not.toHaveBeenCalled(); // one piece still shows it

    templates.release('m_1');
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS);
    expect(disposeTemplate).toHaveBeenCalledWith(first);

    expect(await templates.acquire('m_1')).not.toBe(first);
    expect(parseModel).toHaveBeenCalledTimes(2);
  });

  it('keeps the model when a piece comes back before the delay is over', async () => {
    const { models, templates } = setup();
    models.files.set('m_1', makeStoredModel());
    const first = await templates.acquire('m_1');

    templates.release('m_1');
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS - 100);
    expect(await templates.acquire('m_1')).toBe(first);
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS * 2);

    expect(disposeTemplate).not.toHaveBeenCalled();
  });

  it('takes over a template parsed for an import so the file is not parsed twice, and frees it when nobody asks', async () => {
    const { models, templates } = setup();
    const parsed = makeTemplate();

    templates.prime('m_1', parsed);
    expect(await templates.acquire('m_1')).toBe(parsed);
    expect(models.callsTo('get')).toHaveLength(0);
    expect(parseModel).not.toHaveBeenCalled();

    templates.release('m_1');
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS);
    expect(disposeTemplate).toHaveBeenCalledWith(parsed);
  });

  it('frees a primed template nobody picked up', async () => {
    const { templates } = setup();
    const parsed = makeTemplate();

    templates.prime('m_1', parsed);
    await vi.advanceTimersByTimeAsync(FREE_AFTER_MS);

    expect(disposeTemplate).toHaveBeenCalledWith(parsed);
  });

  it('caps the pictures of a loaded template to the quality tier, and never touches a primed one', async () => {
    const { models, templates } = setup();
    models.files.set('m_1', makeStoredModel());

    tier.now = 'eco';
    const eco = await templates.acquire('m_1');
    tier.now = 'ultra';
    await templates.acquire('m_2');
    models.files.set('m_3', makeStoredModel());
    await templates.acquire('m_3');
    templates.prime('m_4', makeTemplate());
    await templates.acquire('m_4');

    expect(shrinkTemplateTextures).toHaveBeenNthCalledWith(1, eco, TIER_MODEL_BUDGET.eco.texturePx);
    expect(shrinkTemplateTextures).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      TIER_MODEL_BUDGET.ultra.texturePx,
    );
    expect(shrinkTemplateTextures).toHaveBeenCalledTimes(2); // m_2 is not on this device, m_4 was primed
  });
});
