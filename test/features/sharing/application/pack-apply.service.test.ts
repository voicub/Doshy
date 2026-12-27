import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import {
  makeCustomPiece,
  makeModelPiece,
} from '@test/features/catalog/domain/custom-piece.fixture';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { toBase64 } from '@/core/utils/base64.utils';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import type { ICustomCatalogRepository } from '@/features/catalog/domain/custom-catalog.repository.interface';
import type { ImportPlan } from '@/features/catalog/domain/piece-share-merge.utils';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

type PlanItem = { id: string; kind: string };
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create(() => ({ plan: { items: [] as PlanItem[] } })) };
});

const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const emptyPlan = (over: Partial<ImportPlan> = {}): ImportPlan => ({
  add: [],
  replace: [],
  skipped: 0,
  models: [],
  ...over,
});

async function load() {
  vi.resetModules(); // a fresh store per test
  bindFake<ICustomCatalogRepository>(
    CATALOG_TYPES.CustomCatalogRepository,
    new FakeCustomCatalogRepository(),
  );
  const models = bindFake<IModelStore>(
    MODELS_TYPES.ModelStore,
    new FakeModelStore(),
  ) as FakeModelStore;
  const { useCustom } = await import('@/features/catalog/application/custom.store');
  const { useStore } = await import('@/features/plans/application/plans.store');
  const service = await import('@/features/sharing/application/pack-apply.service');
  (useStore as unknown as { setState: (s: object) => void }).setState({ plan: { items: [] } });
  return {
    models,
    useCustom,
    service,
    useStore: useStore as unknown as { setState: (s: object) => void },
  };
}

afterEach(() => resetFakes());

describe('readPackFile', () => {
  it('refuses a file that is too big before reading its text', async () => {
    const { service } = await load();
    const text = vi.fn(async () => '');
    const read = await service.readPackFile({ size: 10 ** 9, text } as unknown as File);
    expect(read.ok).toBe(false);
    expect(text).not.toHaveBeenCalled();
  });

  it('says why a file that is not a pack was refused', async () => {
    const { service } = await load();
    const read = await service.readPackFile({
      size: 12,
      text: async () => 'not a pack!',
    } as unknown as File);
    expect(read).toMatchObject({ ok: false });
  });
});

describe('modelStates', () => {
  it('marks a stored model as the same file or another file, and leaves models this device has not got out', async () => {
    const { models, service } = await load();
    models.files.set('a', { ext: 'glb', buf: bytes(1, 2, 3) });
    models.files.set('b', { ext: 'glb', buf: bytes(9, 9, 9) });
    const states = await service.modelStates([
      { id: 'a', ext: 'glb', b64: toBase64(bytes(1, 2, 3)) },
      { id: 'b', ext: 'glb', b64: toBase64(bytes(1, 2, 3)) },
      { id: 'c', ext: 'glb', b64: toBase64(bytes(7)) },
    ]);
    expect([...states]).toEqual([
      ['a', 'same'],
      ['b', 'other'],
    ]);
  });
});

describe('applyImport', () => {
  it('stores the model files first, then the pieces, and counts what went in', async () => {
    const { models, service, useCustom } = await load();
    const piece = makeModelPiece('my_chair_ab12', 'm1');
    const added = await service.applyImport(
      emptyPlan({ add: [piece], models: [{ id: 'm1', ext: 'glb', b64: toBase64(bytes(5, 6)) }] }),
    );
    expect(added.count).toBe(1);
    expect(models.files.get('m1')?.buf.byteLength).toBe(2);
    expect(useCustom.getState().pieces.map((p) => p.kind)).toEqual(['my_chair_ab12']);
  });

  it('adds nothing and removes the model files already kept when one cannot be stored', async () => {
    const { models, service, useCustom } = await load();
    models.failNext('put', new Error('no room')); // the first file fails
    const plan = emptyPlan({
      add: [makeModelPiece('my_a_ab12', 'm1'), makeModelPiece('my_b_ab12', 'm2')],
      models: [
        { id: 'm1', ext: 'glb', b64: toBase64(bytes(1)) },
        { id: 'm2', ext: 'glb', b64: toBase64(bytes(2)) },
      ],
    });
    await expect(service.applyImport(plan)).rejects.toThrow('no room');
    expect(useCustom.getState().pieces).toEqual([]);
    expect(models.files.size).toBe(0);
  });

  it('undo takes the added pieces out again and deletes their model files', async () => {
    const { models, service, useCustom } = await load();
    const piece = makeModelPiece('my_chair_ab12', 'm1');
    const added = await service.applyImport(
      emptyPlan({ add: [piece], models: [{ id: 'm1', ext: 'glb', b64: toBase64(bytes(5)) }] }),
    );
    added.undo();
    expect(useCustom.getState().pieces).toEqual([]);
    await vi.waitFor(() => expect(models.files.has('m1')).toBe(false));
  });

  it('undo puts a replaced piece back as it was', async () => {
    const { service, useCustom } = await load();
    const old = makeCustomPiece('my_table_ab12', { name: 'Old table' });
    useCustom.getState().add([old]);
    const added = await service.applyImport(
      emptyPlan({ replace: [{ ...old, name: 'New table' }] }),
    );
    expect(useCustom.getState().pieces[0].name).toBe('New table');
    added.undo();
    expect(useCustom.getState().pieces[0].name).toBe('Old table');
  });

  it('keeps the old model file of a replaced piece until the import is made final, then drops it', async () => {
    const { models, service, useCustom } = await load();
    models.files.set('old', { ext: 'glb', buf: bytes(1) });
    models.files.set('new', { ext: 'glb', buf: bytes(2) });
    useCustom.getState().add([makeModelPiece('my_sofa_ab12', 'old')]);
    const added = await service.applyImport(
      emptyPlan({ replace: [makeModelPiece('my_sofa_ab12', 'new')] }),
    );
    expect(models.files.has('old')).toBe(true);
    added.commit();
    await vi.waitFor(() => expect(models.files.has('old')).toBe(false));
    expect(models.files.has('new')).toBe(true);
    added.undo(); // too late: committing ended the chance to undo
    expect(useCustom.getState().pieces[0].model?.id).toBe('new');
  });
});

describe('placedCount and removePack', () => {
  it('counts the items of the plan on screen that use the pieces', async () => {
    const { service, useStore } = await load();
    useStore.setState({
      plan: {
        items: [
          { id: '1', kind: 'a' },
          { id: '2', kind: 'b' },
          { id: '3', kind: 'a' },
        ],
      },
    });
    expect(service.placedCount(['a'])).toBe(2);
    expect(service.placedCount(['a', 'b'])).toBe(3);
    expect(service.placedCount([])).toBe(0);
  });

  it('deletes every piece of the pack and nothing else', async () => {
    const { service, useCustom } = await load();
    const pack = { id: 'pk_1', name: 'Pack', at: 1 };
    useCustom
      .getState()
      .add([
        makeCustomPiece('my_a_ab12', { pack }),
        makeCustomPiece('my_b_ab12', { pack }),
        makeCustomPiece('my_c_ab12'),
      ]);
    service.removePack({ pack, kinds: ['my_a_ab12', 'my_b_ab12'] });
    expect(useCustom.getState().pieces.map((p) => p.kind)).toEqual(['my_c_ab12']);
  });
});

describe('makePack', () => {
  it('reads each model file once and builds the pack text', async () => {
    const { models, service } = await load();
    models.files.set('m1', { ext: 'glb', buf: bytes(1, 2) });
    const built = await service.makePack({ name: 'Mine' }, [
      makeModelPiece('my_a_ab12', 'm1'),
      makeModelPiece('my_b_ab12', 'm1'),
    ]);
    expect(built.ok).toBe(true);
    expect(models.callsTo('get')).toHaveLength(1);
    if (built.ok)
      expect(JSON.parse(built.text)).toMatchObject({
        name: 'Mine',
        models: [{ id: 'm1', ext: 'glb' }],
      });
  });

  it('refuses a pack whose model file is not on this device', async () => {
    const { service } = await load();
    const built = await service.makePack({ name: 'Mine' }, [makeModelPiece('my_a_ab12', 'gone')]);
    expect(built).toMatchObject({ ok: false });
  });

  it('puts the original file of an optimised piece in the pack, and applying the import keeps both files while a piece uses them', async () => {
    const { models, service, useCustom } = await load();
    models.files.set('m_new', { ext: 'glb', buf: bytes(1, 2) });
    models.files.set('m_orig', { ext: 'glb', buf: bytes(3, 4, 5) });
    const piece = {
      ...makeModelPiece('my_alex_ab12', 'm_new'),
      optimise: { preset: 'light' as const, from: 'm_orig' },
    };
    const built = await service.makePack({ name: 'Mine' }, [piece]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const file = JSON.parse(built.text) as {
      models: { id: string }[];
      pieces: { optimise: unknown }[];
    };
    expect(file.models.map((m) => m.id).sort()).toEqual(['m_new', 'm_orig']);
    expect(file.pieces[0].optimise).toEqual({ preset: 'light', from: 'm_orig' });

    // removing the piece later drops both files; one that is still used by another piece stays
    useCustom.getState().add([piece, makeModelPiece('my_other_cd34', 'm_orig')]);
    useCustom.getState().remove(piece.kind);
    await vi.waitFor(() => expect(models.files.has('m_new')).toBe(false));
    expect(models.files.has('m_orig')).toBe(true);
  });
});
