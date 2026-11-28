import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

/**
 * The plan store holding `plan` with no history, no selection and every other field at its initial value: the starter flat is never what a test
 * works on. The store module is loaded once (its import graph is the catalog, the plan tools and the sync engine, about a second to load), and
 * `getInitialState` gives every test the state a fresh store has.
 */
function load(plan: Plan = makePlan()) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan });
  return { useStore, get: () => useStore.getState() };
}
const A = { x: 0, y: 0 };
const B = { x: 4, y: 0 };
const upstairs = (plan: Plan, level: string): Plan => ({
  ...plan,
  levels: [
    { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
    { id: level, name: 'Upstairs', elevation: 2.78, height: 2.78 },
  ],
});

describe('plan store', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('addWall', () => {
    it('draws a plaster wall on the active level as one undo step', () => {
      const { get } = load();

      get().addWall(A, B);

      expect(get().plan.walls).toHaveLength(1);
      expect(get().plan.walls[0]).toMatchObject({ a: A, b: B, style: 'plaster', level: 'L0' });
      expect(get().past).toHaveLength(1);
    });

    it('gives a fence its own height and thickness', () => {
      const { get } = load();

      get().addWall(A, B, 'fence_picket');

      const [wall] = get().plan.walls;
      expect(wall.style).toBe('fence_picket');
      expect(wall.height).toBeGreaterThan(0);
      expect(wall.height).toBeLessThan(2);
      expect(wall.thickness).toBeGreaterThan(0);
    });

    it('lands on the level being worked on', () => {
      const { get } = load();
      const top = get().addLevel();
      expect(get().activeLevel).toBe(top);

      get().addWall(A, B);
      get().setActiveLevel('L0');
      get().addWall(A, { x: 0, y: 3 });

      expect(get().plan.walls.map((w) => w.level)).toEqual([top, 'L0']);
    });
  });

  describe('addRoom', () => {
    it('adds a wooden room named after how many rooms its level has', () => {
      const { get } = load();

      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });
      get().addRoom({ x: 3, y: 0, w: 3, h: 3 });

      expect(get().plan.rooms.map((r) => [r.name, r.floor, r.level])).toEqual([
        ['Room 1', 'wood', 'L0'],
        ['Room 2', 'wood', 'L0'],
      ]);
    });

    it('counts the rooms of each level on its own', () => {
      const { get } = load();
      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });
      const top = get().addLevel();

      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });

      expect(get().plan.rooms.at(-1)).toMatchObject({ name: 'Room 1', level: top });
    });

    it('extends its host with the host name, floor, colour and level', () => {
      const host = makeRoom({
        id: 'host',
        name: 'Kitchen',
        floor: 'tile',
        color: '#aabbcc',
        level: 'L0',
      });
      const { get } = load(makePlan({ rooms: [host] }));

      get().addRoom({ x: 4, y: 0, w: 2, h: 2, parent: 'host' });

      expect(get().plan.rooms.at(-1)).toMatchObject({
        name: 'Kitchen extension',
        floor: 'tile',
        color: '#aabbcc',
        parent: 'host',
        level: 'L0',
      });
    });

    it('makes an ordinary room when the host is itself an extension or does not exist', () => {
      const part = makeRoom({ id: 'part', parent: 'host' });
      const { get } = load(makePlan({ rooms: [makeRoom({ id: 'host' }), part] }));

      get().addRoom({ x: 9, y: 9, w: 1, h: 1, parent: 'part' });
      get().addRoom({ x: 9, y: 9, w: 1, h: 1, parent: 'nobody' });

      const added = get().plan.rooms.slice(2);
      expect(added.map((r) => r.parent)).toEqual([undefined, undefined]);
      expect(added.map((r) => r.name)).toEqual(['Room 3', 'Room 4']);
    });
  });

  describe('addOpening', () => {
    const wall = makeWall({ id: 'w1' }); // 4 m long, on the ground level

    it('keeps an opening inside its wall', () => {
      const { get } = load(makePlan({ walls: [wall] }));

      get().addOpening({ wallId: 'w1', t: 0, width: 0.9, type: 'door', sill: 0, height: 2.05 });

      const [door] = get().plan.openings;
      expect(door.t).toBeCloseTo(0.45 / 4); // half its width from the wall end
      expect(door.width).toBe(0.9);
    });

    it('shrinks an opening wider than its wall to the wall', () => {
      const { get } = load(makePlan({ walls: [wall] }));

      get().addOpening({ wallId: 'w1', t: 0.5, width: 10, type: 'window', sill: 0.9, height: 1.2 });

      expect(get().plan.openings[0]).toMatchObject({ width: 4, t: 0.5 });
    });

    it('keeps the top of an opening under the ceiling', () => {
      const { get } = load(makePlan({ walls: [wall] }));

      get().addOpening({ wallId: 'w1', t: 0.5, width: 0.9, type: 'window', sill: 1, height: 3 });

      const [window] = get().plan.openings;
      expect(window.sill + window.height).toBeCloseTo(2.58);
    });

    it('follows its wall to the level the wall is on', () => {
      const plan = upstairs(makePlan({ walls: [makeWall({ id: 'w1', level: 'L1' })] }), 'L1');
      const { get } = load(plan);

      get().addOpening({ wallId: 'w1', t: 0.5, width: 0.9, type: 'door', sill: 0, height: 2.05 });

      expect(get().activeLevel).toBe('L0');
      expect(get().plan.openings[0].level).toBe('L1');
    });
  });

  describe('addItem', () => {
    it('puts the piece on the active level and selects it in Furniture mode', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'furniture' });

      get().addItem('ektorp', 2, 3);

      expect(get().plan.items[0]).toMatchObject({
        kind: 'ektorp',
        x: 2,
        y: 3,
        rot: 0,
        level: 'L0',
      });
      expect(get().sel).toEqual({ type: 'item', id: get().plan.items[0].id });
      expect(get().tool).toBe('select');
    });

    it('does not select a sofa in Plan mode, which only edits pillars', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'plan' });

      get().addItem('ektorp', 2, 3);
      expect(get().sel).toBeNull();

      get().addItem('column', 1, 1);
      expect(get().sel).toEqual({ type: 'item', id: get().plan.items[1].id });
    });
  });

  describe('patch', () => {
    const plan = makePlan({
      walls: [makeWall({ id: 'w1' }), makeWall({ id: 'w2', a: { x: 0, y: 3 }, b: { x: 2, y: 3 } })],
      openings: [makeOpening({ id: 'o1', wallId: 'w1' })],
    });

    it('changes only the row asked for', () => {
      const { get } = load(plan);

      get().patch('wall', 'w2', { style: 'brick' });

      expect(get().plan.walls.map((w) => w.style)).toEqual(['plaster', 'brick']);
    });

    it('keeps an opening valid for its wall when it is resized', () => {
      const { get } = load(plan);

      get().patch('opening', 'o1', { width: 99 });

      expect(get().plan.openings[0].width).toBe(4);
    });

    it('keeps an opening inside its wall when it is moved', () => {
      const { get } = load(plan);

      get().patch('opening', 'o1', { t: 5 });

      const [door] = get().plan.openings;
      expect(door.t).toBeCloseTo(1 - 0.45 / 4);
      expect(door.width).toBe(0.9);
    });

    it('never lets an opening get lower than a handle, or taller than the wall', () => {
      const { get } = load(plan);

      get().patch('opening', 'o1', { sill: 2, height: 5 });

      const [door] = get().plan.openings;
      expect(door.sill + door.height).toBeLessThanOrEqual(2.58 + 1e-9);
      expect(door.height).toBeGreaterThanOrEqual(0.2);
    });

    it('is one undo step', () => {
      const { get } = load(plan);

      get().patch('wall', 'w1', { style: 'brick' });
      get().undo();

      expect(get().plan).toBe(plan);
    });
  });

  describe('remove', () => {
    const plan = makePlan({
      walls: [makeWall({ id: 'w1' }), makeWall({ id: 'w2', a: { x: 0, y: 3 }, b: { x: 4, y: 3 } })],
      openings: [
        makeOpening({ id: 'o1', wallId: 'w1' }),
        makeOpening({ id: 'o2', wallId: 'w1', t: 0.9 }),
        makeOpening({ id: 'o3', wallId: 'w2' }),
      ],
      rooms: [makeRoom({ id: 'r1' })],
    });

    it('takes the openings of a removed wall with it, and no others', () => {
      const { get } = load(plan);

      get().remove('wall', 'w1');

      expect(get().plan.walls.map((w) => w.id)).toEqual(['w2']);
      expect(get().plan.openings.map((o) => o.id)).toEqual(['o3']);
    });

    it('brings the wall and its openings back with one undo', () => {
      const { get } = load(plan);
      get().remove('wall', 'w1');

      get().undo();

      expect(get().plan.walls.map((w) => w.id)).toEqual(['w1', 'w2']);
      expect(get().plan.openings.map((o) => o.id)).toEqual(['o1', 'o2', 'o3']);
    });

    it('removes one opening and leaves its wall', () => {
      const { get } = load(plan);

      get().remove('opening', 'o2');

      expect(get().plan.openings.map((o) => o.id)).toEqual(['o1', 'o3']);
      expect(get().plan.walls).toHaveLength(2);
    });

    it('removes a room without touching the walls, and clears the selection', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan', sel: { type: 'room', id: 'r1' } });

      get().remove('room', 'r1');

      expect(get().plan.rooms).toEqual([]);
      expect(get().plan.walls).toHaveLength(2);
      expect(get().sel).toBeNull();
    });
  });

  describe('undo and redo', () => {
    it('steps back and forward through edits', () => {
      const { get } = load();
      get().addWall(A, B);
      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });

      get().undo();
      expect([get().plan.walls.length, get().plan.rooms.length]).toEqual([1, 0]);
      get().undo();
      expect([get().plan.walls.length, get().plan.rooms.length]).toEqual([0, 0]);
      get().redo();
      expect([get().plan.walls.length, get().plan.rooms.length]).toEqual([1, 0]);
      get().redo();
      expect([get().plan.walls.length, get().plan.rooms.length]).toEqual([1, 1]);
    });

    it('does nothing with nothing to undo or redo', () => {
      const plan = makePlan();
      const { get } = load(plan);

      get().undo();
      get().redo();

      expect(get().plan).toBe(plan);
    });

    it('forgets what could be redone after a new edit', () => {
      const { get } = load();
      get().addWall(A, B);
      get().undo();
      expect(get().future).toHaveLength(1);

      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });

      expect(get().future).toEqual([]);
      get().redo();
      expect(get().plan.walls).toEqual([]);
    });

    it('drops the selection when undo removes what was selected', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'plan' });
      get().addWall(A, B);
      const [wall] = get().plan.walls;
      get().select({ type: 'wall', id: wall.id });
      expect(get().sel).not.toBeNull();

      get().undo();

      expect(get().sel).toBeNull();
    });

    it('makes everything between beginEdit and endEdit one step, and no step when nothing changed', () => {
      const { get } = load(makePlan({ walls: [makeWall({ id: 'w1' })] }));

      get().beginEdit();
      get().patch('wall', 'w1', { style: 'brick' });
      get().patch('wall', 'w1', { style: 'concrete' });
      get().patch('wall', 'w1', { color: '#ffffff' });
      get().endEdit();
      expect(get().past).toHaveLength(1);
      expect(get().gesture).toBe(false);

      get().beginEdit();
      get().endEdit();
      expect(get().past).toHaveLength(1);

      get().undo();
      expect(get().plan.walls[0]).toMatchObject({ style: 'plaster' });
      expect(get().plan.walls[0].color).toBeUndefined();
    });
  });

  describe('setPlan', () => {
    it('clears the selection and fills in a building, levels and the dimensions of old openings', () => {
      const { useStore, get } = load(makePlan({ walls: [makeWall({ id: 'w1' })] }));
      useStore.setState({ view: 'plan', sel: { type: 'wall', id: 'w1' } });
      const legacy = makePlan({
        walls: [makeWall({ id: 'n1' })],
        openings: [
          { id: 'd', wallId: 'n1', t: 0.5, width: 0.9, type: 'door' } as Plan['openings'][number],
        ],
      });

      get().setPlan(legacy);

      expect(get().sel).toBeNull();
      expect(get().plan.building).toEqual({ type: 'apartment' });
      expect(get().plan.levels?.length).toBeGreaterThan(0);
      expect(get().plan.openings[0]).toMatchObject({ sill: 0, height: expect.any(Number) });
      expect(get().plan.openings[0].height).toBeGreaterThan(1.8);
    });

    it('keeps the active level when the new plan has it', () => {
      const { get } = load(upstairs(makePlan(), 'L1'));
      get().setActiveLevel('L1');

      get().setPlan(upstairs(makePlan({ walls: [makeWall()] }), 'L1'));

      expect(get().activeLevel).toBe('L1');
    });

    it('falls back to the first level when the new plan does not have the active one', () => {
      const { get } = load(upstairs(makePlan(), 'L1'));
      get().setActiveLevel('L1');

      get().setPlan(makePlan({ walls: [makeWall()] }));

      expect(get().activeLevel).toBe(get().plan.levels?.[0].id);
    });

    it('is one undo step back to the plan it replaced', () => {
      const first = makePlan({ walls: [makeWall({ id: 'w1' })] });
      const { get } = load(first);

      get().setPlan(makePlan({ walls: [makeWall({ id: 'w9' }), makeWall({ id: 'w8' })] }));
      expect(get().plan.walls).toHaveLength(2);
      get().undo();

      expect(get().plan).toBe(first);
    });
  });

  describe('views and tools', () => {
    it('refuses a drawing tool outside the Plan mode and keeps the selection', () => {
      const { useStore, get } = load(makePlan({ walls: [makeWall({ id: 'w1' })] }));
      useStore.setState({ view: 'live', sel: { type: 'wall', id: 'w1' } });

      get().setTool('wall');

      expect(get().tool).toBe('select');
      expect(get().sel).toEqual({ type: 'wall', id: 'w1' });
    });

    it('takes a drawing tool in the Plan mode and clears the selection', () => {
      const { useStore, get } = load(makePlan({ walls: [makeWall({ id: 'w1' })] }));
      useStore.setState({ view: 'plan', sel: { type: 'wall', id: 'w1' } });

      get().setTool('wall');

      expect(get().tool).toBe('wall');
      expect(get().sel).toBeNull();
    });

    it('lets Furniture mode place pieces and paint but not draw walls', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'furniture' });

      get().setTool('wall');
      expect(get().tool).toBe('select');
      get().setTool('add:sofa');
      expect(get().tool).toBe('add:sofa');
      get().setTool('paint');
      expect(get().tool).toBe('paint');
    });

    it('lets Plan mode draw but not place furniture', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'plan' });

      get().setTool('add:sofa');

      expect(get().tool).toBe('select');
    });

    it('always accepts the select tool', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'plan' });
      get().setTool('wall');

      useStore.setState({ view: 'live' });
      get().setTool('select');

      expect(get().tool).toBe('select');
    });

    it('goes back to the select tool, no selection and no room isolation when the view changes', () => {
      const { useStore, get } = load();
      useStore.setState({ view: 'plan' });
      get().setTool('wall');
      get().setIsolatedRoom('r1');

      get().setView('furniture');

      expect(get()).toMatchObject({
        view: 'furniture',
        tool: 'select',
        sel: null,
        isolatedRoom: null,
      });
    });
  });

  describe('select', () => {
    const plan = upstairs(
      makePlan({
        walls: [makeWall({ id: 'w0' }), makeWall({ id: 'w1', level: 'L1' })],
        rooms: [makeRoom({ id: 'r0' })],
        items: [
          makeItem({ id: 'sofa1', kind: 'ektorp' }),
          makeItem({ id: 'col1', kind: 'column' }),
        ],
      }),
      'L1',
    );

    it('selects nothing in the live view', () => {
      const { get } = load(plan);

      get().select({ type: 'wall', id: 'w0' });

      expect(get().sel).toBeNull();
    });

    it('selects a wall or a room in Plan mode but not furniture', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan' });

      get().select({ type: 'wall', id: 'w0' });
      expect(get().sel).toEqual({ type: 'wall', id: 'w0' });
      get().select({ type: 'room', id: 'r0' });
      expect(get().sel).toEqual({ type: 'room', id: 'r0' });
      get().select({ type: 'item', id: 'sofa1' });
      expect(get().sel).toEqual({ type: 'room', id: 'r0' });
    });

    it('selects a pillar in Plan mode and any other item in Furniture mode', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan' });
      get().select({ type: 'item', id: 'col1' });
      expect(get().sel).toEqual({ type: 'item', id: 'col1' });

      useStore.setState({ view: 'furniture', sel: null });
      get().select({ type: 'item', id: 'col1' });
      expect(get().sel).toBeNull();
      get().select({ type: 'item', id: 'sofa1' });
      expect(get().sel).toEqual({ type: 'item', id: 'sofa1' });
    });

    it('refuses a type the view does not select', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'furniture' });

      get().select({ type: 'wall', id: 'w0' });

      expect(get().sel).toBeNull();
    });

    it('edits one level at a time: a wall on another level cannot be selected until that level is open', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan' });

      get().select({ type: 'wall', id: 'w1' });
      expect(get().sel).toBeNull();

      get().setActiveLevel('L1');
      get().select({ type: 'wall', id: 'w1' });
      expect(get().sel).toEqual({ type: 'wall', id: 'w1' });
    });

    it('refuses something that is not in the plan', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan' });

      get().select({ type: 'wall', id: 'ghost' });

      expect(get().sel).toBeNull();
    });

    it('clears the selection with null', () => {
      const { useStore, get } = load(plan);
      useStore.setState({ view: 'plan' });
      get().select({ type: 'wall', id: 'w0' });

      get().select(null);

      expect(get().sel).toBeNull();
    });
  });

  describe('levels', () => {
    it('adds a level above the highest, makes it active and names it', () => {
      const { get } = load();

      const id = get().addLevel();

      const levels = get().plan.levels ?? [];
      expect(levels).toHaveLength(2);
      expect(get().activeLevel).toBe(id);
      expect(levels[1]).toMatchObject({ id, name: 'Level 2' });
      expect(levels[1].elevation).toBeCloseTo(levels[0].elevation + levels[0].height);
    });

    it('starts a copy of a level with new ids for its walls and openings that follow their copies', () => {
      const plan = makePlan({
        walls: [makeWall({ id: 'w1' })],
        openings: [makeOpening({ id: 'o1', wallId: 'w1' })],
      });
      const { get } = load(plan);

      const id = get().addLevel({ copyFrom: 'L0' });

      const copiedWall = get().plan.walls.find((w) => w.level === id);
      const copiedOpening = get().plan.openings.find((o) => o.level === id);
      expect(copiedWall?.id).not.toBe('w1');
      expect(copiedOpening?.wallId).toBe(copiedWall?.id);
      expect(get().plan.walls).toHaveLength(2);
    });

    it('is one undo step', () => {
      const { get } = load();
      get().addLevel();

      get().undo();

      expect(get().plan.levels ?? []).toHaveLength(0);
    });

    it('removes a level with everything on it and falls back to the first level when it was active', () => {
      const { get } = load();
      const top = get().addLevel();
      get().addWall(A, B);
      get().addRoom({ x: 0, y: 0, w: 3, h: 3 });
      expect(get().activeLevel).toBe(top);

      get().removeLevel(top);

      expect(get().plan.levels?.map((l) => l.id)).toEqual(['L0']);
      expect(get().plan.walls).toEqual([]);
      expect(get().plan.rooms).toEqual([]);
      expect(get().activeLevel).toBe('L0');
    });

    it('keeps the active level when another level is removed', () => {
      const { get } = load();
      const one = get().addLevel();
      const two = get().addLevel();
      expect(get().activeLevel).toBe(two);

      get().removeLevel(one);

      expect(get().activeLevel).toBe(two);
      expect(get().plan.levels?.map((l) => l.id)).toEqual(['L0', two]);
    });

    it('drops a selection that was on the removed level', () => {
      const { useStore, get } = load();
      const top = get().addLevel();
      useStore.setState({ view: 'plan' });
      get().addWall(A, B);
      const [wall] = get().plan.walls;
      get().select({ type: 'wall', id: wall.id });
      expect(get().sel).not.toBeNull();

      get().removeLevel(top);

      expect(get().sel).toBeNull();
    });

    it('keeps the last level', () => {
      const { get } = load();
      get().addWall(A, B);
      const plan = get().plan;
      const steps = get().past.length;

      get().removeLevel('L0');

      expect(get().plan).toBe(plan);
      expect(get().past).toHaveLength(steps);
    });

    it('ignores a level that does not exist', () => {
      const { get } = load();
      get().addLevel();
      const steps = get().past.length;

      get().removeLevel('L9');
      get().setActiveLevel('L9');

      expect(get().past).toHaveLength(steps);
      expect(get().activeLevel).toBe('L1');
    });

    it('clears the selection when another level is opened', () => {
      const { useStore, get } = load();
      get().addLevel();
      useStore.setState({ view: 'plan' });
      get().addWall(A, B);
      get().select({ type: 'wall', id: get().plan.walls[0].id });

      get().setActiveLevel('L0');

      expect(get().sel).toBeNull();
      expect(get().activeLevel).toBe('L0');
    });
  });

  describe('loading a saved plan', () => {
    function loadSaved(saved: Record<string, unknown>) {
      const { useStore } = load();
      const merge = useStore.persist.getOptions().merge;
      if (!merge) throw new Error('the plan store has no merge step');
      return merge(saved, useStore.getState());
    }

    it('falls back to the first level when the saved active level is gone', () => {
      const saved = loadSaved({ plan: makePlan(), activeLevel: 'L9' });

      expect(saved.activeLevel).toBe(saved.plan.levels?.[0].id);
    });

    it('keeps a saved active level that exists', () => {
      const saved = loadSaved({ plan: upstairs(makePlan(), 'L1'), activeLevel: 'L1' });

      expect(saved.activeLevel).toBe('L1');
    });

    it('reads the old Edit mode as the Plan mode and an unknown view as the live view', () => {
      expect(loadSaved({ plan: makePlan(), view: 'edit' }).view).toBe('plan');
      expect(loadSaved({ plan: makePlan(), view: 'nonsense' }).view).toBe('live');
      expect(loadSaved({ plan: makePlan(), view: 'furniture' }).view).toBe('furniture');
    });

    it('falls back to showing every level for an unknown level view', () => {
      expect(loadSaved({ plan: makePlan(), levelView: 'sideways' }).levelView).toBe('all');
      expect(loadSaved({ plan: makePlan(), levelView: 'only' }).levelView).toBe('only');
    });

    it('starts with no undo history and no open gesture', () => {
      const saved = loadSaved({
        plan: makePlan(),
        past: [makePlan()],
        future: [makePlan()],
        gesture: true,
      });

      expect(saved).toMatchObject({ past: [], future: [], gesture: false });
    });

    it('gives a plan saved before levels a building and one level', () => {
      const saved = loadSaved({ plan: makePlan({ walls: [makeWall()] }) });

      expect(saved.plan.building).toEqual({ type: 'apartment' });
      expect(saved.plan.levels).toHaveLength(1);
      expect(saved.plan.walls).toHaveLength(1);
    });
  });
});
