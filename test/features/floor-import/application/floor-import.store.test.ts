import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyImport } from '@/features/floor-import/application/apply-import.service';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import { parsedFromLines } from '@/features/floor-import/domain/import-prepare.utils';
import type { ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { flat } from '@test/features/floor-import/domain/floor-import.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const parsed = (): ParsedFloor => ({
  source: 'dxf',
  measured: flat(),
  unit: 'm',
  layers: [{ name: 'WALLS', walls: 6 }],
  notes: [],
});
const GROUND = [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 }];

beforeEach(() => {
  vi.useFakeTimers(); // the persisted plan store schedules its save with a timer
  useStore.setState(useStore.getInitialState(), true);
  useFloorImport.setState(useFloorImport.getInitialState(), true);
});
afterEach(() => vi.useRealTimers());

describe('floor import session', () => {
  it('starts with a new floor when the floor has walls and with a replace when it is empty', () => {
    useFloorImport.getState().start(parsed(), 'a.dxf', { x: 0, y: 0 }, 'L0', true);
    expect(useFloorImport.getState().options.mode).toBe('level');
    useFloorImport.getState().start(parsed(), 'a.dxf', { x: 0, y: 0 }, 'L0', false);
    expect(useFloorImport.getState().options.mode).toBe('replace');
  });

  it('makes the two-point match from four clicks, in the order drawing, plan, drawing, plan', () => {
    const s = useFloorImport.getState();
    s.start(parsed(), 'a.dxf', { x: 0, y: 0 }, 'L0', true);
    s.matchStart();
    for (const p of [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 4, y: 0 },
      { x: 14, y: 10 },
    ])
      useFloorImport.getState().matchPoint(p);
    const { match, matchPts } = useFloorImport.getState();
    expect(matchPts).toBeNull();
    expect(match).toMatchObject({ scale: 1, dx: 10, dy: 10 });
    expect(Math.abs(match?.turn ?? 1)).toBeLessThan(1e-9);
  });

  it('forgets an old match when the placing changes, and takes at most two north points', () => {
    const s = useFloorImport.getState();
    s.start(parsed(), 'a.dxf', { x: 0, y: 0 }, 'L0', true);
    s.matchStart();
    for (const p of [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 4, y: 0 },
      { x: 5, y: 1 },
    ])
      useFloorImport.getState().matchPoint(p);
    useFloorImport.getState().setPlace({ turn: 90 });
    expect(useFloorImport.getState().match).toBeNull();
    useFloorImport.getState().northStart();
    for (const p of [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ])
      useFloorImport.getState().northPoint(p);
    expect(useFloorImport.getState().northPts).toHaveLength(2);
  });

  it("snaps a picture's lines without moving them or switching double lines on", () => {
    useFloorImport
      .getState()
      .start(
        parsedFromLines([{ a: { x: 0, y: 0 }, b: { x: 4, y: 0 } }]),
        'Lines',
        null,
        'L0',
        true,
      );
    const s = useFloorImport.getState();
    expect(s.options.mode).toBe('snap');
    expect(s.place).toMatchObject({ squareUp: false, centre: null });
    expect(s.tidy?.doubleLines).toBe(false);
  });
});

describe('applyImport', () => {
  it('adds the walls and rooms as ONE undo step and leaves the import', () => {
    useStore.setState({ plan: makePlan({ levels: GROUND, building: { type: 'house' } }) });
    useFloorImport.getState().start(parsed(), 'a.dxf', { x: 5, y: 3 }, 'L0', false);
    const level = applyImport();
    const plan = useStore.getState().plan;
    expect(level).toBe('L0');
    expect(plan.walls).toHaveLength(6);
    expect(plan.rooms).toHaveLength(3);
    expect(useFloorImport.getState().parsed).toBeNull();
    useStore.getState().undo();
    expect(useStore.getState().plan.walls).toHaveLength(0);
  });

  it('adds a new floor and switches to it', () => {
    useStore.setState({
      plan: makePlan({
        levels: GROUND,
        building: { type: 'house' },
        walls: [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, style: 'plaster', level: 'L0' }],
      }),
    });
    useFloorImport.getState().start(parsed(), 'a.dxf', { x: 5, y: 3 }, 'L0', true);
    const level = applyImport();
    expect(level).not.toBe('L0');
    expect(useStore.getState().activeLevel).toBe(level);
    expect(useStore.getState().plan.walls.filter((w) => w.level === 'L0')).toHaveLength(1);
  });

  it('does nothing without a file', () => {
    expect(applyImport()).toBeNull();
  });
});
