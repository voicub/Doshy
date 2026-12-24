import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { PickedModel } from '@/features/models/domain/model-finder.model';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
// the model "reads" as a 4 x 1.8 x 1 m lamp the way the optimiser leaves it: a base and a shade, each its own material
vi.mock('@/features/models/domain/model-load.utils', () => ({
  parseModel: async (buf: ArrayBuffer) => {
    if (buf.byteLength === 0) throw new Error('bad');
    const root = new Group();
    for (const name of ['Base metal', 'Lamp shade']) {
      const m = new MeshStandardMaterial();
      m.name = name;
      root.add(new Mesh(new BoxGeometry(1, 1, 1), m));
    }
    return { root, size: { x: 4, y: 1.8, z: 1 } };
  },
  disposeTemplate: () => undefined,
}));

const UID = '0123456789abcdef0123456789abcdef';
const picked = (glb = new ArrayBuffer(8)): PickedModel => ({
  glb,
  attribution: {
    source: 'sketchfab',
    uid: UID,
    name: 'Cosy sofa',
    author: 'Jane',
    authorUrl: 'https://sketchfab.com/jane',
    license: 'by',
    licenseLabel: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    line: '',
    sourceUrl: 'https://sketchfab.com/3d-models/x',
  },
  before: {} as PickedModel['before'],
  after: {} as PickedModel['after'],
});

async function load() {
  vi.resetModules();
  bindFake(CATALOG_TYPES.CustomCatalogRepository, new FakeCustomCatalogRepository());
  const models = bindFake(MODELS_TYPES.ModelStore, new FakeModelStore());
  const primed: string[] = [];
  bindFake(MODELS_TYPES.ModelTemplates, {
    prime: (id: string) => primed.push(id),
    renderThumb: async () => 'data:image/png;base64,AAAA',
  });
  const { useStore } = await import('@/features/plans/application/plans.store');
  const { useCustom } = await import('@/features/catalog/application/custom.store');
  const { swapToModel } = await import('@/features/catalog/application/swap-piece-model.service');
  const item = makeItem({
    id: 's1',
    x: 3,
    y: 2,
    rot: 90,
    elev: 0.2,
    entity: 'light.sofa',
    level: 'L0',
    locked: true,
    w: 2,
    d: 0.9,
    h: 0.8,
  });
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan({ items: [item] }) });
  return { useStore, useCustom, swapToModel, models, primed, item };
}

afterEach(() => {
  resetFakes();
  vi.useRealTimers();
});

describe('swapToModel', () => {
  it('replaces the piece by the model, keeps where it stands, and one undo brings it back', async () => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    const { useStore, useCustom, swapToModel, models, primed, item } = await load();

    expect(await swapToModel('s1', picked())).toBeNull();

    const now = useStore.getState().plan.items[0];
    const piece = useCustom.getState().pieces[0];
    expect(now).toEqual({ ...item, kind: piece.kind, w: 1.777, d: 0.444, h: 0.8 });
    expect(piece.source).toMatchObject({ type: 'sketchfab', id: UID, license: 'by' });
    expect(piece.model && models.files.has(piece.model.id)).toBe(true);
    expect(primed).toEqual([piece.model?.id]);
    expect(piece.thumb).toBeTruthy();
    expect(useStore.getState().past).toHaveLength(1);

    useStore.getState().undo();

    expect(useStore.getState().plan.items[0]).toEqual(item);
    expect(useCustom.getState().pieces).toHaveLength(1); // the model piece stays in My pieces
  });

  it('refuses a car, naming why, and changes nothing', async () => {
    const { useStore, useCustom, swapToModel, models } = await load();
    const car = makeItem({ id: 'c1', kind: 'car_mitsubishi_outlander' });
    useStore.setState({ plan: makePlan({ items: [car] }) });

    const problem = await swapToModel('c1', picked());

    expect(problem).toMatch(/car/i);
    expect(useStore.getState().plan.items).toEqual([car]);
    expect(useCustom.getState().pieces).toEqual([]);
    expect(models.files.size).toBe(0);
  });

  it('says so when the model cannot be read, and changes nothing', async () => {
    const { useStore, useCustom, swapToModel, item } = await load();

    const problem = await swapToModel('s1', picked(new ArrayBuffer(0)));

    expect(problem).toMatch(/3D model/);
    expect(useStore.getState().plan.items).toEqual([item]);
    expect(useCustom.getState().pieces).toEqual([]);
  });

  it('says so when the piece is gone', async () => {
    const { swapToModel } = await load();
    expect(await swapToModel('nope', picked())).toMatch(/not in the plan/);
  });

  it('replaces a ceiling pendant by a model light: hung where the old light was, the entity kept, the shade glowing', async () => {
    vi.useFakeTimers();
    const { useStore, useCustom, swapToModel } = await load();
    const pendant = makeItem({
      id: 'p1',
      kind: 'dc_ceiling_pendant_globe_45',
      x: 2,
      y: 3,
      entity: 'light.hall',
      level: 'L0',
      w: 0.45,
      d: 0.45,
      h: 2.6,
    });
    useStore.setState({ plan: makePlan({ items: [pendant] }) });

    expect(await swapToModel('p1', picked())).toBeNull();

    const now = useStore.getState().plan.items[0];
    const piece = useCustom.getState().pieces[0];
    expect(piece.light?.role).toBe('pendant');
    expect(piece.glow).toEqual(['Lamp shade']); // the material called shade glows from the start, the base does not
    expect(now.entity).toBe('light.hall');
    expect(now).toMatchObject({ kind: piece.kind, x: 2, y: 3, rot: 0 });
    expect((now.elev ?? 0) + now.h).toBeLessThanOrEqual(2.6);
    expect(now.elev).toBeGreaterThan(1);
    expect(useStore.getState().past).toHaveLength(1); // one undo step

    useStore.getState().undo();
    expect(useStore.getState().plan.items[0]).toEqual(pendant);
  });

  it('replaces a wall light and keeps it on the wall', async () => {
    vi.useFakeTimers();
    const { useStore, useCustom, swapToModel } = await load();
    const sconce = makeItem({
      id: 'w1',
      kind: 'dc_sconce_classic',
      x: 1,
      y: 0.1,
      rot: 0,
      entity: 'light.wall',
      level: 'L0',
      w: 0.18,
      d: 0.3,
      h: 1.95,
    });
    useStore.setState({ plan: makePlan({ items: [sconce] }) });

    expect(await swapToModel('w1', picked())).toBeNull();

    expect(useCustom.getState().pieces[0]).toMatchObject({
      wall: true,
      light: { role: 'wall' },
    });
    expect(useStore.getState().plan.items[0].elev).toBeGreaterThan(1);
  });
});
