import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeCustomCatalogRepository } from '@test/features/catalog/domain/custom-catalog.repository.fake';
import { makeModelPiece } from '@test/features/catalog/domain/custom-piece.fixture';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { CATALOG_TYPES } from '@/features/catalog/domain/catalog.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ModelPart, PartsDetection } from '@/features/models/domain/model-parts.model';
import type { Template } from '@/features/models/domain/model-template.model';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
// each new model "reads" as a 0.5 m cube with one material called Wood
vi.mock('@/features/models/domain/model-load.utils', () => ({
  parseModel: async (buf: ArrayBuffer) => {
    if (buf.byteLength === 0) throw new Error('bad');
    const m = new MeshStandardMaterial();
    m.name = 'Wood';
    return {
      root: new Group().add(new Mesh(new BoxGeometry(1, 1, 1), m)),
      size: { x: 0.5, y: 0.5, z: 0.5 },
    };
  },
  disposeTemplate: () => undefined,
}));
// the engine is stubbed: a list of ids per piece and a GLB as long as the list (an empty id list or the id "bad" fails)
vi.mock('@/features/models/domain/model-parts-select.utils', () => ({
  piecesFor: (_parts: unknown, selected: Iterable<string>, mode: string) => {
    const ids = [...selected];
    return !ids.length ? [] : mode === 'together' ? [ids] : ids.map((id) => [id]);
  },
}));
vi.mock('@/features/models/domain/model-parts-extract.utils', () => ({
  extractParts: async (_root: unknown, _d: unknown, ids: string[]) => {
    if (ids.includes('bad')) throw new Error('boom');
    return { glb: new ArrayBuffer(ids.length), size: { x: 0.5, y: 0.5, z: 0.5 }, triangles: 12 };
  },
}));

const UID = '0123456789abcdef0123456789abcdef';
const part = (id: string): ModelPart => ({
  id,
  name: id,
  triangles: 12,
  size: { x: 0.5, y: 0.5, z: 0.5 },
  min: [0, 0, 0],
  max: [0.5, 0.5, 0.5],
  group: 'g',
  pieces: [],
});
const detection = (ids: string[]): PartsDetection => ({
  source: 'nodes',
  parts: ids.map(part),
  triangles: ids.length * 12,
  coarse: false,
});
// a 2 m wide pack of cubes, 1 : 1 with the piece below
const tpl: Template = {
  root: new Group(),
  size: { x: 2, y: 0.5, z: 0.5 } as Template['size'],
};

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
  const service = await import('@/features/catalog/application/split-piece.service');
  const piece = {
    ...makeModelPiece('my_eket_ab12', 'm_old'),
    name: 'Eket',
    w: 2,
    d: 0.5,
    h: 0.5,
    source: { type: 'sketchfab', id: UID, name: 'Eket', license: 'by' } as const,
    tags: 'eket',
  };
  useCustom.getState().add([piece]);
  const item = makeItem({
    id: 's1',
    kind: piece.kind,
    x: 3,
    y: 2,
    rot: 90,
    elev: 0.2,
    entity: 'light.sofa',
    level: 'L0',
    locked: true,
    w: 2,
    d: 0.5,
    h: 0.5,
    tint: { all: '#112233', materials: { Wood: '#ff0000', Gone: '#00ff00' } },
  });
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan({ items: [item] }) });
  return { ...service, useStore, useCustom, models, primed, piece, item };
}

afterEach(() => {
  resetFakes();
  vi.useRealTimers();
});

describe('runSplit', () => {
  it('makes a new piece with the credits, keeps the original, and replaces the placed piece in one undo step', async () => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    const { runSplit, useStore, useCustom, models, primed, piece, item } = await load();

    const out = await runSplit({
      piece,
      item,
      tpl,
      detection: detection(['p1', 'p2']),
      selected: new Set(['p1']),
      mode: 'together',
      replace: true,
    });

    expect(out.problem).toBeUndefined();
    const made = useCustom.getState().pieces.find((p) => p.kind !== piece.kind);
    expect(made).toMatchObject({
      name: 'Eket (part)',
      w: 0.5,
      d: 0.5,
      h: 0.5,
      source: piece.source,
      tags: 'eket',
      thumb: 'data:image/png;base64,AAAA',
    });
    expect(made?.model && models.files.has(made.model.id)).toBe(true);
    expect(primed).toEqual([made?.model?.id]);
    expect(useCustom.getState().pieces.find((p) => p.kind === piece.kind)).toEqual(piece); // untouched
    expect(models.files.has('m_old')).toBe(false); // nothing was written under the original id

    const now = useStore.getState().plan.items[0];
    expect(now).toEqual({
      ...item,
      kind: made?.kind,
      w: 0.5,
      d: 0.5,
      h: 0.5,
      tint: { all: '#112233', materials: { Wood: '#ff0000' } }, // the material the new model no longer has is dropped
    });
    expect(useStore.getState().past).toHaveLength(1);
    useStore.getState().undo();
    expect(useStore.getState().plan.items[0]).toEqual(item);
  });

  it('makes one piece per part, numbered, and never replaces when there are several', async () => {
    vi.useFakeTimers();
    const { runSplit, useStore, useCustom, piece, item } = await load();

    const out = await runSplit({
      piece,
      item,
      tpl,
      detection: detection(['p1', 'p2']),
      selected: new Set(['p1', 'p2']),
      mode: 'each',
      replace: true,
    });

    expect(out.problem).toBeUndefined();
    expect(out.problem === undefined && out.replaced).toBe(false);
    expect(useCustom.getState().pieces.map((p) => p.name)).toEqual([
      'Eket',
      'Eket (part 1)',
      'Eket (part 2)',
    ]);
    expect(useStore.getState().plan.items[0]).toEqual(item);
  });

  it('uses the name the owner typed', async () => {
    vi.useFakeTimers();
    const { runSplit, useCustom, piece } = await load();
    await runSplit({
      piece,
      tpl,
      detection: detection(['p1']),
      selected: new Set(['p1']),
      mode: 'together',
      name: 'Single cube',
    });
    expect(useCustom.getState().pieces.at(-1)?.name).toBe('Single cube (part)');
  });

  it('leaves the piece in My pieces when the placed piece was deleted meanwhile', async () => {
    vi.useFakeTimers();
    const { runSplit, useStore, useCustom, piece, item } = await load();
    useStore.setState({ plan: makePlan({ items: [] }) });

    const out = await runSplit({
      piece,
      item,
      tpl,
      detection: detection(['p1']),
      selected: new Set(['p1']),
      mode: 'together',
      replace: true,
    });

    expect(out.problem === undefined && out.replaced).toBe(false);
    expect(useCustom.getState().pieces).toHaveLength(2);
  });

  it('adds nothing and keeps no model file when a later piece fails', async () => {
    vi.useFakeTimers();
    const { runSplit, useCustom, models, piece } = await load();

    const out = await runSplit({
      piece,
      tpl,
      detection: detection(['p1', 'bad']),
      selected: new Set(['p1', 'bad']),
      mode: 'each',
    });

    expect(out.problem).toMatch(/could not be turned into a model/);
    expect(useCustom.getState().pieces).toEqual([piece]);
    expect(models.files.size).toBe(0);
  });

  it('says so when nothing is chosen', async () => {
    const { runSplit, useCustom, piece } = await load();
    const out = await runSplit({
      piece,
      tpl,
      detection: detection(['p1']),
      selected: new Set(),
      mode: 'together',
    });
    expect(out.problem).toMatch(/at least one part/);
    expect(useCustom.getState().pieces).toEqual([piece]);
  });
});

describe('extractForImport', () => {
  it('gives the chosen parts as one file, and a sentence when it fails', async () => {
    const { extractForImport } = await load();
    const ok = await extractForImport({
      tpl,
      detection: detection(['p1', 'p2']),
      selected: new Set(['p1', 'p2']),
    });
    expect(ok).toBeInstanceOf(ArrayBuffer);
    expect((ok as ArrayBuffer).byteLength).toBe(2);
    expect(
      await extractForImport({ tpl, detection: detection(['bad']), selected: new Set(['bad']) }),
    ).toMatch(/could not be turned into a model/);
    expect(
      await extractForImport({ tpl, detection: detection(['p1']), selected: new Set() }),
    ).toMatch(/at least one part/);
  });
});
