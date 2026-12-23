import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import { makeModelPiece } from '@test/features/catalog/domain/custom-piece.fixture';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import { FLOOR_PHOTO_TYPES } from '@/features/floor-photo/domain/floor-photo.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const UID = '0123456789abcdef0123456789abcdef';

/** Exports `plan` and returns the JSON of the file the browser would download. */
async function exported(pieces: CustomPiece[], kinds: string[]) {
  vi.resetModules();
  bindFake(CATALOG_TYPES.CustomCatalogRepository, new FakeCustomCatalogRepository());
  bindFake(MODELS_TYPES.ModelStore, new FakeModelStore());
  bindFake(TRACE_TYPES.PlanFileUseCase, { imageFor: async () => null });
  bindFake(FLOOR_PHOTO_TYPES.PlanFileUseCase, { blocksFor: async () => null });
  let blob: Blob | undefined;
  vi.stubGlobal('document', { createElement: () => ({ click: () => undefined }) });
  vi.stubGlobal('URL', {
    createObjectURL: (b: Blob) => {
      blob = b;
      return 'blob:x';
    },
    revokeObjectURL: () => undefined,
  });
  const { useCustom } = await import('@/features/catalog/application/custom.store');
  useCustom.getState().add(pieces);
  const { exportPlan } = await import('@/features/plans/application/plan-file.service');
  await exportPlan(
    makePlan({ items: kinds.map((kind, i) => makeItem({ id: `i${i}`, kind })) }),
    null,
  );
  return JSON.parse(await (blob as Blob).text());
}

afterEach(() => {
  resetFakes();
});

describe('exportPlan credits note', () => {
  it('carries the readable Sketchfab credit of the models the plan uses', async () => {
    const sf = {
      ...makeModelPiece('my_sofa_aaaa', 'm_a'),
      source: {
        type: 'sketchfab' as const,
        id: UID,
        name: 'Cosy sofa',
        authors: 'Jane',
        license: 'by' as const,
      },
    };
    const file = await exported([sf, makeModelPiece('my_unused_bbbb', 'm_b')], ['my_sofa_aaaa']);
    expect(file.custom.credits[0]).toBe('Downloadable models are provided by Sketchfab');
    expect(file.custom.credits[1]).toContain('Cosy sofa');
    expect(file.custom.credits).toHaveLength(2);
    expect(file.custom.pieces[0].source.id).toBe(UID);
  });

  it('adds no credits when no used piece came from Sketchfab', async () => {
    const file = await exported([makeModelPiece('my_plain_cccc', 'm_c')], ['my_plain_cccc']);
    expect(file.custom.pieces).toHaveLength(1);
    expect('credits' in file.custom).toBe(false);
  });
});
