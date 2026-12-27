import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import { makeModelPiece } from '@test/features/catalog/domain/custom-piece.fixture';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const optimiser = vi.hoisted(() => ({
  fail: false,
  seen: [] as { first: number; preset: string }[],
}));
const statsOf = (triangles: number): ModelStats => ({
  triangles,
  farTriangles: null,
  drawCalls: 1,
  materials: 1,
  textures: 1,
  textureBytes: 1,
  textureMax: 512,
  fileBytes: 1,
});
// the "optimiser" writes a file of a size that tells the preset (light 4, standard 12) and notes which source it was given
vi.mock('@/features/models/domain/model-optimise.utils', () => ({
  optimiseModelFile: async (
    buf: ArrayBuffer,
    preset: 'light' | 'standard' | 'high',
    onStep?: (f: number, l: string) => void,
  ) => {
    onStep?.(0.5, 'Working');
    optimiser.seen.push({ first: new Uint8Array(buf)[0], preset });
    if (optimiser.fail) throw new Error('The optimiser broke');
    const size = preset === 'light' ? 4 : 12;
    return {
      glb: new Uint8Array(size).fill(preset === 'light' ? 7 : 8).buffer,
      before: statsOf(31_000),
      after: statsOf(size * 1000),
    };
  },
}));

const ORIGINAL = new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1])
  .buffer;

async function load() {
  vi.resetModules();
  optimiser.fail = false;
  optimiser.seen = [];
  bindFake(CATALOG_TYPES.CustomCatalogRepository, new FakeCustomCatalogRepository());
  const models = bindFake(MODELS_TYPES.ModelStore, new FakeModelStore());
  const forgotten: string[] = [];
  const stats = { stats: async () => null, forget: (id: string) => void forgotten.push(id) };
  bindFake(MODELS_TYPES.Stats, stats);
  models.files.set('m_orig', { ext: 'glb', buf: ORIGINAL });
  const { useStore } = await import('@/features/plans/application/plans.store');
  const { useCustom } = await import('@/features/catalog/application/custom.store');
  const { ModelReoptimiseService } =
    await import('@/features/models/application/model-reoptimise.service');
  const piece: CustomPiece = {
    ...makeModelPiece('my_alex_ab12', 'm_orig'),
    name: 'ALEX',
    model: { id: 'm_orig', ext: 'glb', bytes: ORIGINAL.byteLength },
    thumb: 'data:image/png;base64,AAAA',
  };
  useCustom.getState().add([piece]);
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({
    plan: makePlan({
      items: [makeItem({ id: 'a', kind: piece.kind, w: piece.w, d: piece.d, h: piece.h })],
    }),
  });
  const service = new ModelReoptimiseService(models, stats);
  const current = () =>
    useCustom.getState().pieces.find((p) => p.kind === piece.kind) as CustomPiece;
  return { service, models, useCustom, useStore, piece, current, forgotten };
}

afterEach(() => {
  resetFakes();
});

describe('ModelReoptimiseService.apply', () => {
  it('stores the result as a new model, points the piece at it and keeps the original, the size and every setting', async () => {
    const { service, models, piece, current, useStore, forgotten } = await load();
    const steps: string[] = [];

    const out = await service.apply({ kind: piece.kind, preset: 'standard' }, (_, l) =>
      steps.push(l),
    );

    const now = current();
    expect(steps).toEqual(['Working']);
    expect(out.after.triangles).toBe(12_000);
    expect(now.model?.id).not.toBe('m_orig');
    expect(now.model).toMatchObject({ ext: 'glb', bytes: 12 });
    expect(now.optimise).toEqual({ preset: 'standard', from: 'm_orig' });
    expect([now.w, now.d, now.h, now.name, now.thumb]).toEqual([
      piece.w,
      piece.d,
      piece.h,
      'ALEX',
      piece.thumb,
    ]);
    expect(models.files.get(now.model!.id)?.buf.byteLength).toBe(12);
    expect(models.files.get('m_orig')?.buf).toBe(ORIGINAL); // the source is never touched
    expect(forgotten).toEqual(expect.arrayContaining(['m_orig', now.model!.id]));
    // the placed copy still points at the same piece
    expect(useStore.getState().plan.items[0].kind).toBe(piece.kind);
  });

  it('applies then restores to the very same piece, byte for byte, and removes the optimised file', async () => {
    const { service, models, piece, current } = await load();
    const before = JSON.stringify(current());

    await service.apply({ kind: piece.kind, preset: 'light' }, undefined);
    const optimisedId = current().model!.id;
    expect(JSON.stringify(current())).not.toBe(before);
    await service.restore(piece.kind);

    expect(JSON.stringify(current())).toBe(before);
    expect(models.files.has(optimisedId)).toBe(false);
    expect(models.files.has('m_orig')).toBe(true);
  });

  it('never compounds: a second apply starts again from the original and replaces the earlier optimised file', async () => {
    const { service, models, piece, current } = await load();

    await service.apply({ kind: piece.kind, preset: 'standard' });
    const first = current().model!.id;
    await service.apply({ kind: piece.kind, preset: 'light' });
    const now = current();

    expect(optimiser.seen).toEqual([
      { first: 1, preset: 'standard' },
      { first: 1, preset: 'light' }, // both runs read the original (filled with 1), never the standard result (filled with 8)
    ]);
    expect(now.optimise).toEqual({ preset: 'light', from: 'm_orig' });
    expect(models.files.has(first)).toBe(false);
    expect(models.files.get(now.model!.id)?.buf.byteLength).toBe(4);
    expect([...models.files.keys()].sort()).toEqual([now.model!.id, 'm_orig'].sort());
  });

  it('leaves the piece and every file exactly as they were when the optimiser fails', async () => {
    const { service, models, piece, current } = await load();
    const piecesBefore = JSON.stringify(current());
    const filesBefore = [...models.files.keys()];
    optimiser.fail = true;

    await expect(service.apply({ kind: piece.kind, preset: 'light' })).rejects.toThrow(
      'The optimiser broke',
    );

    expect(JSON.stringify(current())).toBe(piecesBefore);
    expect([...models.files.keys()]).toEqual(filesBefore);
  });

  it('leaves everything as it was when the new file cannot be kept', async () => {
    const { service, models, piece, current } = await load();
    const before = JSON.stringify(current());
    models.failNext('put', new Error('No room on the server'));

    await expect(service.apply({ kind: piece.kind, preset: 'light' })).rejects.toThrow(
      'No room on the server',
    );

    expect(JSON.stringify(current())).toBe(before);
    expect([...models.files.keys()]).toEqual(['m_orig']);
  });

  it('does not keep the new file when the piece was removed while the model was being prepared', async () => {
    const { service, models, piece, useCustom } = await load();
    const release = models.holdNext('put');
    const run = service.apply({ kind: piece.kind, preset: 'light' });
    const rejected = expect(run).rejects.toThrow('not in My pieces');
    await vi.waitFor(() => expect(models.callsTo('put')).toHaveLength(1));
    useCustom.getState().remove(piece.kind);
    release();
    await rejected;
    await vi.waitFor(() => expect(models.files.size).toBe(0)); // remove() deleted the original (nothing else keeps it), the new file went too
  });

  it('says so in plain words when the original is not on this device, or the piece is gone', async () => {
    const { service, models, piece, current } = await load();
    models.files.delete('m_orig');
    const before = JSON.stringify(current());

    await expect(service.apply({ kind: piece.kind, preset: 'light' })).rejects.toThrow(
      'not on this device',
    );
    await expect(service.apply({ kind: 'my_nothing_0000', preset: 'light' })).rejects.toThrow(
      'not in My pieces',
    );

    expect(JSON.stringify(current())).toBe(before);
    expect(optimiser.seen).toEqual([]);
  });
});

describe('ModelReoptimiseService.restore', () => {
  it('does nothing for a piece that was not optimised, and is safe to call twice', async () => {
    const { service, piece, current, models } = await load();
    const before = JSON.stringify(current());
    await service.restore(piece.kind);
    expect(JSON.stringify(current())).toBe(before);

    await service.apply({ kind: piece.kind, preset: 'light' });
    await service.restore(piece.kind);
    const restored = JSON.stringify(current());
    await service.restore(piece.kind);
    expect(JSON.stringify(current())).toBe(restored);
    expect(restored).toBe(before);
    expect([...models.files.keys()]).toEqual(['m_orig']);
  });

  it('keeps the optimised file while another piece still draws it, and fails plainly without the original', async () => {
    const { service, piece, current, models, useCustom } = await load();
    await service.apply({ kind: piece.kind, preset: 'light' });
    const optimisedId = current().model!.id;
    useCustom.getState().add([{ ...makeModelPiece('my_copy_cd34', optimisedId), name: 'Copy' }]);

    await service.restore(piece.kind);
    expect(models.files.has(optimisedId)).toBe(true);

    await service.apply({ kind: piece.kind, preset: 'light' });
    const before = JSON.stringify(current());
    models.files.delete('m_orig');
    await expect(service.restore(piece.kind)).rejects.toThrow('not on this device');
    expect(JSON.stringify(current())).toBe(before);
  });

  it('removing an optimised piece removes its file and its original, unless another piece keeps them', async () => {
    const { service, piece, current, models, useCustom } = await load();
    await service.apply({ kind: piece.kind, preset: 'light' });
    const optimisedId = current().model!.id;
    useCustom.getState().add([{ ...makeModelPiece('my_keeps_ef56', 'm_orig'), name: 'Keeps' }]);

    useCustom.getState().remove(piece.kind);
    await vi.waitFor(() => expect(models.files.has(optimisedId)).toBe(false));
    expect(models.files.has('m_orig')).toBe(true); // another piece still draws the original

    useCustom.getState().remove('my_keeps_ef56');
    await vi.waitFor(() => expect(models.files.has('m_orig')).toBe(false));
  });
});
