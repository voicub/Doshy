import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import {
  makeCustomPiece,
  makeModelPiece,
} from '@test/features/catalog/domain/custom-piece.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import type { ICustomCatalogRepository } from '@/features/catalog/domain/custom-catalog.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

type PlanItem = { id: string; kind: string; w: number; d: number; h: number };

vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create(() => ({ plan: { items: [] as PlanItem[] } })) };
});

async function load(seed?: unknown) {
  vi.resetModules(); // a fresh store per test
  const repository = bindFake<ICustomCatalogRepository>(
    CATALOG_TYPES.CustomCatalogRepository,
    new FakeCustomCatalogRepository(),
  );
  const models = bindFake<IModelStore>(
    MODELS_TYPES.ModelStore,
    new FakeModelStore(),
  ) as FakeModelStore;
  if (seed !== undefined)
    (repository as FakeCustomCatalogRepository).texts.set(
      'housey-custom',
      JSON.stringify({ state: seed, version: 1 }),
    );
  const { useCustom } = await import('@/features/catalog/application/custom.store');
  const { useStore } = await import('@/features/plans/application/plans.store');
  const { CATALOG } = await import('@/features/catalog/domain/catalog.utils'); // the registry of this fresh module graph
  (useStore as unknown as { setState: (s: object) => void }).setState({ plan: { items: [] } }); // the mocked plan store outlives a module reset
  return {
    CATALOG,
    models,
    repository: repository as FakeCustomCatalogRepository,
    useCustom,
    useStore: useStore as unknown as {
      setState: (s: object) => void;
      getState: () => { plan: { items: PlanItem[] } };
    },
  };
}

afterEach(() => {
  resetFakes();
});

describe('the custom pieces store', () => {
  it('starts empty when nothing is stored', async () => {
    const { useCustom } = await load();
    expect(useCustom.getState()).toMatchObject({ pieces: [], favs: [] });
  });

  it('loads the stored pieces on creation, drops broken ones and registers the good ones in the catalog', async () => {
    const good = makeCustomPiece('my_a_ab12');
    const { CATALOG, useCustom } = await load({
      pieces: [good, { kind: 'sofa' }],
      favs: ['sofa', 7],
    });
    expect(useCustom.getState().pieces.map((p) => p.kind)).toEqual(['my_a_ab12']);
    expect(useCustom.getState().favs).toEqual(['sofa']);
    expect(CATALOG.my_a_ab12?.label).toBe('Side table');
  });

  it('adds new pieces, keeps the ones whose kind is already there, and writes them to the repository', async () => {
    const { CATALOG, useCustom, repository } = await load();
    const first = makeCustomPiece('my_a_ab12');
    useCustom.getState().add([first]);
    useCustom
      .getState()
      .add([makeCustomPiece('my_a_ab12', { name: 'Other' }), makeCustomPiece('my_b_cd34')]);
    expect(useCustom.getState().pieces.map((p) => [p.kind, p.name])).toEqual([
      ['my_a_ab12', 'Side table'],
      ['my_b_cd34', 'Side table'],
    ]);
    expect(CATALOG.my_b_cd34).toBeDefined();
    expect(repository.stored()).toMatchObject({
      version: 1,
      state: { pieces: [{ kind: 'my_a_ab12' }, { kind: 'my_b_cd34' }] },
    });
  });

  it('turns plan items of a kind that was missing into the real piece when it arrives', async () => {
    const { CATALOG, useCustom, useStore } = await load();
    useStore.setState({ plan: { items: [{ id: 'i1', kind: 'my_a_ab12', w: 1, d: 1, h: 1 }] } });
    expect(CATALOG.my_a_ab12?.model?.missing).toBe(true);
    const before = useStore.getState().plan.items;
    useCustom.getState().add([makeCustomPiece('my_a_ab12')]);
    expect(CATALOG.my_a_ab12?.model).toBeUndefined();
    expect(useStore.getState().plan.items).not.toBe(before);
  });

  it('resizes the plan items that still have the old size when a piece is updated', async () => {
    const { useCustom, useStore } = await load();
    const piece = makeCustomPiece('my_a_ab12');
    useCustom.getState().add([piece]);
    const same = { id: 'i1', kind: piece.kind, w: piece.w, d: piece.d, h: piece.h };
    const moved = { id: 'i2', kind: piece.kind, w: piece.w * 2, d: piece.d, h: piece.h };
    useStore.setState({ plan: { items: [same, moved] } });
    useCustom.getState().update({ ...piece, w: piece.w + 1 });
    const [a, b] = useStore.getState().plan.items;
    expect(a.w).toBeCloseTo(piece.w + 1);
    expect(b.w).toBeCloseTo(piece.w * 2);
  });

  it('removes a piece with its favourite mark and drops it from the catalog', async () => {
    const { CATALOG, useCustom } = await load();
    useCustom.getState().add([makeCustomPiece('my_a_ab12')]);
    useCustom.getState().toggleFav('my_a_ab12');
    useCustom.getState().remove('my_a_ab12');
    expect(useCustom.getState()).toMatchObject({ pieces: [], favs: [] });
    expect(CATALOG.my_a_ab12).toBeUndefined();
  });

  it('deletes the model file of a removed piece only when no other piece still uses it', async () => {
    const { useCustom, models } = await load();
    useCustom
      .getState()
      .add([makeModelPiece('my_a_ab12', 'm1'), makeModelPiece('my_b_cd34', 'm1')]);
    useCustom.getState().remove('my_a_ab12');
    expect(models.callsTo('delete')).toEqual([]);
    useCustom.getState().remove('my_b_cd34');
    expect(models.callsTo('delete').map((c) => c.args)).toEqual([['m1']]);
  });

  it('toggles a favourite on and off', async () => {
    const { useCustom } = await load();
    useCustom.getState().toggleFav('sofa');
    expect(useCustom.getState().favs).toEqual(['sofa']);
    useCustom.getState().toggleFav('sofa');
    expect(useCustom.getState().favs).toEqual([]);
  });

  it('reads the stored text again when the repository says new data arrived', async () => {
    const { CATALOG, useCustom, repository } = await load();
    repository.deliver({ state: { pieces: [makeCustomPiece('my_c_ef56')], favs: [] }, version: 1 });
    await vi.waitFor(() =>
      expect(useCustom.getState().pieces.map((p) => p.kind)).toEqual(['my_c_ef56']),
    );
    expect(CATALOG.my_c_ef56).toBeDefined();
  });
});
