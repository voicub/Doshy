import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { releaseGate, startPlanGate } from '@/app/_shell/scene-gate.runtime';
import { SCENE_KEY } from '@/features/models/application/scene-ready.runtime';
import { useSceneReady } from '@/features/models/application/scene-ready.store';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { FakeModelTemplates } from '@test/features/models/domain/model-templates.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import type { Item } from '@/features/plans/domain/plan.model';

const world = vi.hoisted(() => ({
  state: null as unknown,
  carModels: {} as Record<string, { resource: string }>,
  skinCalls: [] as string[],
  store: null as unknown,
  templates: null as unknown,
}));

vi.mock('@/core/di/container', () => ({
  getInjection: (symbol: symbol) =>
    symbol === Symbol.for('ModelsModelStore') ? world.store : world.templates,
}));
vi.mock('@/features/models/domain/models.module', () => ({})); // binds the real services: the fakes above stand in
vi.mock('@/core/lib/quality.store', () => ({ useQuality: { getState: () => ({ tier: 'eco' }) } }));
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => world.state },
}));
vi.mock('@/features/cars/application/car-model.store', () => ({
  useCarModels: { getState: () => ({ models: world.carModels }) },
}));
vi.mock('@/features/catalog/domain/catalog.utils', () => ({
  CATALOG: {
    my_a: { model: { id: 'm_a' } },
    my_b: { model: { id: 'm_b' } },
    car_x: { car: { id: 'car_x' } },
    ektorp: {},
  },
}));
vi.mock('@/features/scene3d/application/skin-textures.runtime', () => ({
  skinPlan: () => ({ px: 512, look: 256, rough: false, normal: false }),
  acquireSkin: (tex: string, _plan: unknown, onReady: () => void) => {
    world.skinCalls.push(tex);
    onReady();
    return () => {};
  },
}));
vi.mock('@/app/_shell/scene-warm.runtime', () => ({
  warmTemplate: async () => undefined,
  warmScene: async () => undefined,
}));

const SKIN = { materials: { Fabric: { tex: 'look:wood' } } };
const gate = () => useSceneReady.getState();
const held = () => ({ ext: 'glb' as const, buf: new ArrayBuffer(1) });

function show(items: Item[] = [makeItem({ id: 'a', kind: 'my_a' })]) {
  world.state = {
    plan: makePlan({ items }),
    view: 'live',
    activeLevel: 'L0',
    levelView: 'all',
    isolatedRoom: null,
    isolateOpen: false,
  };
}

describe('starting the gate for the loaded plan', () => {
  let templates: FakeModelTemplates;
  let store: FakeModelStore;
  beforeEach(() => {
    vi.useFakeTimers();
    gate().reset();
    templates = new FakeModelTemplates();
    store = new FakeModelStore();
    world.store = store;
    world.templates = templates;
    world.carModels = {};
    world.skinCalls = [];
    show();
  });
  afterEach(() => {
    releaseGate();
    gate().reset();
    vi.useRealTimers();
  });

  it('waits for the distinct models of the pieces in view, cars with a real model included, and not for plain pieces', () => {
    world.carModels = { car_x: { resource: 'carmodel-1' } };
    show([
      makeItem({ id: '1', kind: 'my_a' }),
      makeItem({ id: '2', kind: 'my_a' }),
      makeItem({ id: '3', kind: 'my_b' }),
      makeItem({ id: '4', kind: 'car_x' }),
      makeItem({ id: '5', kind: 'ektorp' }),
    ]);

    startPlanGate(false);

    expect(gate().needed).toEqual(['m_a', 'm_b', 'carmodel-1', SCENE_KEY]);
  });

  it('adds the skin pictures of those pieces and settles them once the registry has them', async () => {
    show([
      makeItem({ id: '1', kind: 'my_a', skin: SKIN }),
      makeItem({ id: '2', kind: 'my_a', skin: SKIN }),
    ]);
    templates.ids.add('m_a');

    startPlanGate(false);
    await vi.advanceTimersByTimeAsync(0);

    expect(gate().needed).toEqual(['m_a', 'skin:look:wood', SCENE_KEY]);
    expect(world.skinCalls).toEqual(['look:wood']); // one hold for two pieces
    expect(gate().end).toBe('all');
  });

  it('is open at once for a plan without imported models', () => {
    show([makeItem({ kind: 'ektorp' })]);

    startPlanGate(false);

    expect(gate().end).toBe('none');
  });

  it('waits at most 12 s on the page when a model is not in this browser', async () => {
    templates.holdNext('acquire');

    startPlanGate(false);
    await vi.advanceTimersByTimeAsync(11_999);
    expect(gate().phase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);

    expect(gate().end).toBe('timeout');
  });

  it('waits at most 8 s in an embedded card', async () => {
    templates.holdNext('acquire');

    startPlanGate(true);
    await vi.advanceTimersByTimeAsync(7_999);
    expect(gate().phase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);

    expect(gate().end).toBe('timeout');
  });

  it('cuts the wait to 5 s when this browser already keeps every model', async () => {
    store.files.set('m_a', held());
    templates.holdNext('acquire');

    startPlanGate(false);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(gate().phase).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1);

    expect(gate().end).toBe('timeout');
  });

  it('keeps the long wait when only some models are kept in this browser', async () => {
    show([makeItem({ id: '1', kind: 'my_a' }), makeItem({ id: '2', kind: 'my_b' })]);
    store.files.set('m_a', held());
    templates.holdNext('acquire');
    templates.holdNext('acquire');

    startPlanGate(false);
    await vi.advanceTimersByTimeAsync(11_999);

    expect(gate().phase).toBe('waiting');
  });

  it('does nothing when the splash already gave up on the plan, and runs once per page start', () => {
    gate().skipIfIdle();

    startPlanGate(false);
    expect(gate().needed).toEqual([]);
    expect(templates.callsTo('acquire')).toHaveLength(0);

    gate().reset();
    startPlanGate(false);
    startPlanGate(false); // the same page start again: nothing new
    expect(templates.callsTo('acquire')).toHaveLength(1);
  });

  it('gives the model holds back when the splash has left', async () => {
    templates.ids.add('m_a');

    startPlanGate(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(templates.held.get('m_a')).toBe(1);
    releaseGate();

    expect(templates.held.get('m_a')).toBe(0);
  });
});
