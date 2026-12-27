import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import { makeModelPiece } from '@test/features/catalog/domain/custom-piece.fixture';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import {
  parseBundle,
  type CustomPiece,
  type PieceSource,
} from '@/features/catalog/domain/custom-catalog.utils';
import { FLOOR_PHOTO_TYPES } from '@/features/floor-photo/domain/floor-photo.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const UID = '0123456789abcdef0123456789abcdef';

/** Exports `plan` and returns the JSON of the file the browser would download. */
async function exported(
  pieces: CustomPiece[],
  kinds: string[],
  files: [string, ArrayBuffer][] = [],
) {
  vi.resetModules();
  bindFake(CATALOG_TYPES.CustomCatalogRepository, new FakeCustomCatalogRepository());
  const store = bindFake(MODELS_TYPES.ModelStore, new FakeModelStore());
  for (const [id, buf] of files) store.files.set(id, { ext: 'glb', buf });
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

  it('lists every library, keeps each piece source through export and import, and adds one Poly Haven line', async () => {
    const withSource = (kind: string, modelId: string, source: PieceSource): CustomPiece => ({
      ...makeModelPiece(kind, modelId),
      source,
    });
    const sources: PieceSource[] = [
      {
        type: 'polypizza',
        id: 'aB3dE5gH7j',
        name: 'Low chair',
        authors: 'Kenney',
        authorUrl: 'https://poly.pizza/u/Kenney',
        license: 'by',
        licenseLabel: 'CC BY 3.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
        url: 'https://poly.pizza/m/aB3dE5gH7j',
      },
      {
        type: 'smithsonian',
        id: '3d_package:12345678-1234-1234-1234-123456789abc',
        name: 'Old vase',
        license: 'cc0',
        url: 'https://3d.si.edu/object/3d/old-vase',
      },
      {
        type: 'url',
        id: 'https://example.com/lamp.glb',
        name: 'Lamp',
        authors: 'Sam',
        license: 'other',
        licenseLabel: 'Studio licence',
        url: 'https://example.com/lamp',
      },
      { type: 'polyhaven', id: 'Chair_01', name: 'Chair', authors: 'Joe' },
    ];
    const pieces = sources.map((s, i) => withSource(`my_p${i}_aaaa`, `m_${i}`, s));
    const file = await exported(
      pieces,
      pieces.map((p) => p.kind),
    );
    const text: string[] = file.custom.credits;
    expect(text[0]).toBe('Models provided by Poly Pizza');
    expect(text[1]).toBe('Smithsonian Open Access, 3D models from the Smithsonian Institution');
    expect(text.join('\n')).toContain('"Low chair" by Kenney');
    expect(text.join('\n')).toContain('"Lamp" by Sam');
    expect(text.at(-1)).toBe('3D assets from Poly Haven (https://polyhaven.com), free and CC0.');
    expect(text.filter((l) => l.includes('Poly Haven'))).toHaveLength(1);
    expect(text.join('\n')).not.toContain('Sketchfab');
    vi.unstubAllGlobals(); // the export stubbed URL; the link checks of parseBundle need the real one
    const back = parseBundle(JSON.parse(JSON.stringify(file.custom)));
    expect(back.pieces.map((p) => p.source)).toEqual(sources);
  });

  it('puts the original model file of an optimised piece in the file, and keeps the note', async () => {
    const piece: CustomPiece = {
      ...makeModelPiece('my_alex_aaaa', 'm_new'),
      optimise: { preset: 'light', from: 'm_orig' },
    };
    const file = await exported(
      [piece],
      ['my_alex_aaaa'],
      [
        ['m_new', new Uint8Array([1, 2, 3]).buffer],
        ['m_orig', new Uint8Array([4, 5, 6, 7]).buffer],
        ['m_other', new Uint8Array([9]).buffer],
      ],
    );
    expect(file.custom.models.map((m: { id: string }) => m.id).sort()).toEqual(['m_new', 'm_orig']);
    expect(file.custom.pieces[0].optimise).toEqual({ preset: 'light', from: 'm_orig' });
    vi.unstubAllGlobals();
    const back = parseBundle(JSON.parse(JSON.stringify(file.custom)));
    expect(back.pieces[0].optimise).toEqual({ preset: 'light', from: 'm_orig' });
    expect(back.models.map((m) => m.id).sort()).toEqual(['m_new', 'm_orig']);
  });
});
