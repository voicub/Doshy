import { describe, expect, it } from 'vitest';
import {
  CACHED_MAX_MS,
  EMBED_MAX_MS,
  FIRST_LOAD_MAX_MS,
  gateKeysOf,
  itemsInView,
  maxWaitMs,
  modelIdOfKind,
  runLimited,
  skinGateKey,
  type ModelDef,
} from '@/features/models/domain/scene-ready.utils';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

const CATALOG: Record<string, ModelDef> = {
  my_sofa: { model: { id: 'm_sofa' } },
  my_lamp: { model: { id: 'm_lamp' } },
  my_gone: { model: { id: 'm_gone', missing: true } },
  car_asx: { car: { id: 'car_asx' } },
  ektorp: {},
};
const CARS = { car_asx: { resource: 'm_asx' } };
const SKIN = { materials: { Fabric: { tex: 'img:skin-0123456789abcdef01234567' } } };

describe('maxWaitMs', () => {
  it('waits longest when models have to come from the server, less when every one is in this browser', () => {
    expect(maxWaitMs(false, false)).toBe(FIRST_LOAD_MAX_MS);
    expect(maxWaitMs(false, true)).toBe(CACHED_MAX_MS);
    expect(FIRST_LOAD_MAX_MS).toBe(12_000);
    expect(CACHED_MAX_MS).toBe(5_000);
  });

  it('gives an embedded card a shorter wait than the page, and the cached wait when nothing travels', () => {
    expect(maxWaitMs(true, false)).toBe(EMBED_MAX_MS);
    expect(EMBED_MAX_MS).toBe(8_000);
    expect(maxWaitMs(true, true)).toBe(CACHED_MAX_MS);
  });
});

describe('modelIdOfKind', () => {
  it('names the stored model of an imported piece and of a car with a fitted real model', () => {
    expect(modelIdOfKind('my_sofa', CATALOG, CARS)).toBe('m_sofa');
    expect(modelIdOfKind('car_asx', CATALOG, CARS)).toBe('m_asx');
  });

  it('is null for plain pieces, a stand-in for a model this device lacks, a car without a real model and an unknown kind', () => {
    expect(modelIdOfKind('ektorp', CATALOG, CARS)).toBeNull();
    expect(modelIdOfKind('my_gone', CATALOG, CARS)).toBeNull();
    expect(modelIdOfKind('car_asx', CATALOG, {})).toBeNull();
    expect(modelIdOfKind('nope', CATALOG, CARS)).toBeNull();
  });
});

describe('gateKeysOf', () => {
  const of = (kinds: string[], skin?: typeof SKIN) =>
    gateKeysOf(
      kinds.map((kind) => ({ kind, skin })),
      (kind) => modelIdOfKind(kind, CATALOG, CARS),
    );

  it('lists each distinct model once: 9 pieces of 5 models wait for 5', () => {
    const keys = of([
      'my_sofa',
      'my_sofa',
      'my_sofa',
      'my_lamp',
      'my_lamp',
      'car_asx',
      'ektorp',
      'my_gone',
      'my_gone',
    ]);
    expect(keys.models).toEqual(['m_sofa', 'm_lamp', 'm_asx']);
  });

  it('collects the skin pictures of pieces that have a model, each once', () => {
    expect(of(['my_sofa', 'my_sofa'], SKIN).skins).toEqual(['img:skin-0123456789abcdef01234567']);
    expect(of(['ektorp', 'my_gone'], SKIN).skins).toEqual([]);
  });

  it('is empty for a plan with no imported models, so nothing holds the splash', () => {
    expect(of(['ektorp'])).toEqual({ models: [], skins: [] });
  });

  it('keeps skin keys apart from model ids', () => {
    expect(skinGateKey('look:wood')).toBe('skin:look:wood');
  });
});

describe('itemsInView', () => {
  const plan = makePlan({
    levels: [
      { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ],
    rooms: [makeRoom({ id: 'r1', x: 0, y: 0, w: 4, h: 3 })],
    items: [
      makeItem({ id: 'a', x: 1, y: 1 }),
      makeItem({ id: 'b', x: 9, y: 9 }),
      makeItem({ id: 'c', level: 'L1', x: 1, y: 1 }),
    ],
  });
  const view = {
    plan,
    view: 'live' as const,
    activeLevel: 'L0',
    levelView: 'all' as const,
    isolatedRoom: null,
    isolateOpen: false,
  };
  const ids = (s: Parameters<typeof itemsInView>[0]) => itemsInView(s).map((i) => i.id);

  it('shows the pieces of every storey in the live view when all storeys are shown', () => {
    expect(ids(view)).toEqual(['a', 'b', 'c']);
  });

  it('leaves out the storeys that are not shown (the models there load after the splash)', () => {
    expect(ids({ ...view, levelView: 'only' })).toEqual(['a', 'b']);
    expect(ids({ ...view, levelView: 'only', activeLevel: 'L1' })).toEqual(['c']);
  });

  it('is only the pieces of the room in a room view', () => {
    expect(ids({ ...view, isolatedRoom: 'r1' })).toEqual(['a']);
  });

  it('is nothing in the 2D plan editor: no model is drawn there', () => {
    expect(ids({ ...view, view: 'plan' })).toEqual([]);
  });
});

describe('runLimited', () => {
  it('runs at most `cap` tasks at once, all of them, in order', async () => {
    let running = 0;
    let peak = 0;
    const started: number[] = [];
    await runLimited([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (n) => {
      started.push(n);
      running++;
      peak = Math.max(peak, running);
      await Promise.resolve();
      await Promise.resolve();
      running--;
    });
    expect(peak).toBe(4);
    expect(started).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('does nothing for an empty list', async () => {
    await expect(runLimited([], 4, async () => undefined)).resolves.toBeUndefined();
  });
});
