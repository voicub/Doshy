import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMPORT,
  bridgeOpenings,
  buildImport,
} from '@/features/floor-import/domain/import-plan.utils';
import { cleanWalls } from '@/features/floor-import/domain/measured-clean.utils';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { flat, seg } from '@test/features/floor-import/domain/floor-import.fixture';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

const opts = { ...DEFAULT_IMPORT, level: 'L0' };
const existing = (): Plan =>
  makePlan({
    levels: [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 }],
    building: { type: 'house' },
    walls: [{ id: 'old', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, style: 'brick', level: 'L0' }],
    openings: [
      {
        id: 'oo',
        wallId: 'old',
        t: 0.5,
        width: 0.9,
        type: 'door',
        sill: 0,
        height: 2.1,
        level: 'L0',
      },
    ],
    rooms: [
      {
        id: 'oldroom',
        name: 'Old',
        x: 0,
        y: 0,
        w: 3,
        h: 3,
        color: '#fff',
        floor: 'wood',
        level: 'L0',
      },
    ],
    items: [{ id: 'sofa', kind: 'ektorp', x: 1, y: 1, rot: 0, w: 2, d: 1, h: 0.8, level: 'L0' }],
  });

describe('buildImport replace', () => {
  it('swaps the level walls, doors and rooms and keeps the furniture', () => {
    const { plan, diff } = buildImport(existing(), flat(), opts);
    expect(plan.walls.some((w) => w.id === 'old')).toBe(false);
    expect(plan.walls).toHaveLength(6);
    expect(plan.openings.every((o) => o.wallId !== 'old')).toBe(true);
    expect(plan.openings).toHaveLength(2);
    expect(plan.rooms.some((r) => r.id === 'oldroom')).toBe(false);
    expect(plan.rooms).toHaveLength(3);
    expect(plan.items.map((i) => i.id)).toEqual(['sofa']);
    expect(diff).toMatchObject({ removeOpenings: 1, removeRooms: 1, addRooms: 3, addOpenings: 2 });
  });

  it('keeps the existing rooms when rooms are switched off', () => {
    const { plan } = buildImport(existing(), flat(), { ...opts, rooms: false });
    expect(plan.rooms.map((r) => r.id)).toEqual(['oldroom']);
  });

  it('puts every door and window on the wall it sits in, at the right place along it', () => {
    const { plan } = buildImport(makePlan(), flat(), { ...opts, level: '' });
    const door = plan.openings.find((o) => o.type === 'door');
    const w = plan.walls.find((x) => x.id === door?.wallId);
    expect(w).toBeDefined();
    expect(w?.a.x).toBe(6);
    expect(w?.b.x).toBe(6);
    const along = Math.abs((door?.t ?? 0) * (w!.b.y - w!.a.y) + w!.a.y);
    expect(along).toBeCloseTo(1.5, 1);
  });

  it('leaves out a door that sits on no wall and says so', () => {
    const m = {
      ...flat(),
      openings: [{ at: { x: 30, y: 30 }, width: 0.9, type: 'door' as const }],
    };
    const { plan, diff } = buildImport(makePlan(), m, opts);
    expect(plan.openings).toEqual([]);
    expect(diff.notes.join(' ')).toMatch(/left out/);
  });
});

describe('buildImport new level', () => {
  it('adds a level on top and leaves the ground floor untouched', () => {
    const before = existing();
    const { plan, level } = buildImport(before, flat(), {
      ...opts,
      mode: 'level',
      levelName: 'Upstairs',
    });
    expect(level).not.toBe('L0');
    expect(plan.levels?.map((l) => l.name)).toEqual(['Ground floor', 'Upstairs']);
    expect(plan.walls.filter((w) => w.level === 'L0')).toEqual(before.walls);
    expect(plan.walls.filter((w) => w.level === level)).toHaveLength(6);
    expect(plan.rooms.filter((r) => r.level === level)).toHaveLength(3);
  });
});

describe('buildImport snap', () => {
  it('moves existing walls and nothing else, and can add the measured walls that are missing', () => {
    const p = makePlan({
      levels: [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 }],
      walls: [{ id: 'n', a: { x: 0, y: 0.1 }, b: { x: 4, y: 0.1 }, style: 'plaster', level: 'L0' }],
      items: existing().items,
    });
    const m = { walls: [seg(0, 0, 4, 0), seg(0, 3, 4, 3)], openings: [], rooms: [], objects: [] };
    const snapped = buildImport(p, m, { ...opts, mode: 'snap' });
    expect(snapped.plan.walls[0].a.y).toBeCloseTo(0, 6);
    expect(snapped.plan.walls).toHaveLength(1);
    expect(snapped.plan.items).toEqual(p.items);
    const more = buildImport(p, m, { ...opts, mode: 'snap', addMissing: true });
    expect(more.plan.walls).toHaveLength(2);
    expect(more.diff.addWalls).toHaveLength(1);
  });

  it('says when nothing is near enough', () => {
    const p = makePlan({
      walls: [{ id: 'n', a: { x: 0, y: 5 }, b: { x: 4, y: 5 }, style: 'plaster' }],
    });
    const r = buildImport(
      p,
      { walls: [seg(0, 0, 4, 0)], openings: [], rooms: [], objects: [] },
      { ...opts, mode: 'snap', level: '' },
    );
    expect(r.diff.moves).toEqual([]);
    expect(r.diff.notes.join(' ')).toMatch(/nothing would move/);
  });
});

describe('objects and doors in CAD gaps', () => {
  it('adds furniture as items of catalog kinds on the new level', () => {
    const m = {
      ...flat(),
      objects: [{ kind: 'ektorp', at: { x: 2, y: 2 }, rot: 90, w: 2, d: 0.9, h: 0.8 }],
    };
    const { plan } = buildImport(makePlan(), m, opts);
    expect(plan.items).toHaveLength(1);
    expect(CATALOG[plan.items[0].kind]).toBeDefined();
    expect(plan.items[0]).toMatchObject({ rot: 90, w: 2 });
  });

  it('bridges the wall a CAD drawing stops at a door so the door has a wall to sit in', () => {
    const drawn = {
      walls: [seg(0, 0, 2.55, 0), seg(3.45, 0, 6, 0)],
      openings: [{ at: { x: 3, y: 0 }, width: 0.9, type: 'door' as const }],
      rooms: [],
      objects: [],
    };
    const bridged = bridgeOpenings(drawn);
    const { walls } = cleanWalls(bridged.walls);
    expect(walls).toHaveLength(1);
    const { plan } = buildImport(makePlan(), { ...bridged, walls }, opts);
    expect(plan.openings).toHaveLength(1);
    expect(plan.openings[0].t).toBeCloseTo(0.5, 1);
  });
});
