import { Group, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CarImportUseCase } from '@/features/cars/data/car-import.usecase';
import { FinderError } from '@/features/cars/domain/car-import.errors';
import type { Measure } from '@/features/cars/domain/car-models.utils';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeTemplate } from '@test/features/models/domain/template.fixture';
import { makeAttribution } from '@test/features/cars/domain/car-model.fixture';

// Reading, optimising and packing a model need a browser (FileReader, canvas): they are replaced here. What this tests is the
// orchestration: the progress, the budget, what is kept in the model store and what becomes of a model without a car shape.
const mocks = vi.hoisted(() => ({
  parseModel: vi.fn(),
  optimiseCar: vi.fn(),
  exportGlb: vi.fn(),
  measureTemplate: vi.fn(),
}));
vi.mock('@/features/models/domain/model-load.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  parseModel: mocks.parseModel,
}));
vi.mock('@/features/cars/domain/car-optimise.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  optimiseCar: mocks.optimiseCar,
  exportGlb: mocks.exportGlb,
}));
vi.mock('@/features/cars/domain/car-template.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  measureTemplate: mocks.measureTemplate,
}));

const MEASURE: Measure = { centre: [0, 0], ground: 0, size: [1.8, 1.5, 4.2], lengthAxis: 'x', front: 1 };
const PACKED = new Uint8Array([9, 9, 9, 9]).buffer;

function setup() {
  const store = new FakeModelStore();
  const useCase = new CarImportUseCase(store);
  const steps: [number, string][] = [];
  return { store, useCase, steps, step: (f: number, label: string) => steps.push([f, label]) };
}

beforeEach(() => {
  mocks.parseModel.mockImplementation(async () => makeTemplate(new Vector3(1, 1, 1)));
  mocks.optimiseCar.mockImplementation(async () => ({
    root: new Group(),
    report: { trianglesBefore: 90000, near: 20000, far: 5000 },
  }));
  mocks.exportGlb.mockResolvedValue(PACKED);
  mocks.measureTemplate.mockReturnValue(MEASURE);
});

describe('CarImportUseCase.keepCarModel', () => {
  it('keeps the packed model in the model store and describes it, turned the way its nose points', async () => {
    const { useCase, store, step } = setup();

    const { entry, trianglesBefore } = await useCase.keepCarModel(
      new ArrayBuffer(8),
      makeAttribution(),
      step,
    );

    expect(entry.resource).toMatch(/^carmodel-aaaaaaaa-.{6}$/);
    expect(store.files.get(entry.resource)).toEqual({ ext: 'glb', buf: PACKED });
    expect(entry).toMatchObject({ triangles: 20000, bytes: 4, attribution: makeAttribution() });
    expect(entry.calib.rotY).toBe(3); // the nose points along +x
    expect(trianglesBefore).toBe(90000);
  });

  it('reports the progress from reading to done, in order', async () => {
    const { useCase, step, steps } = setup();

    await useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step);

    const fractions = steps.map(([f]) => f);
    expect(fractions[0]).toBe(0.3);
    expect(fractions.at(-1)).toBe(1);
    expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
    expect(steps.map(([, label]) => label)).toEqual(['Reading the model', 'Packing', 'Saving', 'Done']);
  });

  it('lifts the triangle limit and allows bigger pictures when every detail is wanted', async () => {
    const { useCase, step } = setup();

    await useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step, { fullDetail: true });
    await useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step);

    expect(mocks.optimiseCar.mock.calls[0][1]).toMatchObject({ near: Infinity, maxTexture: 4096 });
    expect(mocks.optimiseCar.mock.calls[1][1].near).not.toBe(Infinity);
  });

  it('refuses a model without a car shape and keeps nothing', async () => {
    const { useCase, store, step } = setup();
    mocks.measureTemplate.mockReturnValue(null);

    const err = await useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step).catch((e) => e);

    expect(err).toBeInstanceOf(FinderError);
    expect(err.code).toBe('invalid_model');
    expect(store.callsTo('put')).toHaveLength(0);
  });

  it('passes on the error of an unreadable file and keeps nothing', async () => {
    const { useCase, store, step } = setup();
    mocks.parseModel.mockRejectedValueOnce(new Error('Could not read this 3D model.'));

    await expect(useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step)).rejects.toThrow(
      'Could not read this 3D model.',
    );
    expect(store.callsTo('put')).toHaveLength(0);
  });

  it('lets the error of the model store through (too big, no room)', async () => {
    const { useCase, store, step } = setup();
    store.failNext('put', new Error('The server has no room for this model.'));

    await expect(useCase.keepCarModel(new ArrayBuffer(8), makeAttribution(), step)).rejects.toThrow(
      'no room',
    );
  });
});
