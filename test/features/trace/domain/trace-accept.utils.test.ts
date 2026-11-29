import { describe, expect, it } from 'vitest';
import { wallsToAccept } from '@/features/trace/domain/trace-accept.utils';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { makeSeg, makeTrace } from './trace.fixture';

const trace = makeTrace(); // image pixel (400, 300) is plan (0, 0), 1 cm per pixel
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const accept = (
  chosen = [makeSeg()],
  plan = makePlan(),
  level = 'L0',
  style: Parameters<typeof wallsToAccept>[4] = 'plaster',
) => wallsToAccept(plan, trace, chosen, level, style, ids());

describe('wallsToAccept', () => {
  it('turns a stroke into a wall through the image placement, in metres on the grid', () => {
    expect(accept()).toEqual([
      { id: 'n1', a: { x: -2, y: 0 }, b: { x: 2, y: 0 }, style: 'plaster', level: 'L0' },
    ]);
  });

  it('gives each wall its own id, in the order of the suggestions', () => {
    const walls = accept([makeSeg(), makeSeg({ y1: 400, y2: 400 })]);
    expect(walls.map((w) => w.id)).toEqual(['n1', 'n2']);
    expect(walls[1].a.y).toBe(1);
  });

  it('keeps nothing for a stroke that is a pen mark after snapping', () => {
    expect(accept([makeSeg({ x1: 300, x2: 304 })])).toEqual([]);
  });

  it('does not double a wall already on the level, whichever way round it was drawn', () => {
    const same = makePlan({ walls: [makeWall({ a: { x: 2, y: 0 }, b: { x: -2, y: 0 } })] });
    expect(accept([makeSeg()], same)).toEqual([]);
  });

  it('does double nothing among the suggestions themselves', () => {
    expect(accept([makeSeg(), makeSeg({ x1: 600, x2: 200 })])).toHaveLength(1);
  });

  it('only compares with the walls of the level it adds to', () => {
    const levels = [
      { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ];
    const plan = makePlan({
      levels,
      walls: [makeWall({ a: { x: -2, y: 0 }, b: { x: 2, y: 0 }, level: 'L0' })],
    });
    expect(accept([makeSeg()], plan, 'L1')).toEqual([expect.objectContaining({ level: 'L1' })]);
    expect(accept([makeSeg()], plan, 'L0')).toEqual([]);
  });

  it('gives a fence style its own height and thickness', () => {
    const [wall] = accept([makeSeg()], makePlan(), 'L0', 'fence_picket');
    expect(wall).toMatchObject({ style: 'fence_picket', height: 1, thickness: 0.05 });
  });

  it('adds no height or thickness for an ordinary wall style', () => {
    const [wall] = accept();
    expect(wall).not.toHaveProperty('height');
    expect(wall).not.toHaveProperty('thickness');
  });

  it('follows a moved and scaled picture', () => {
    const moved = makeTrace({ x: 1, y: 2, scale: 0.02 });
    const [wall] = wallsToAccept(makePlan(), moved, [makeSeg()], 'L0', 'plaster', ids());
    expect(wall.a).toEqual({ x: -3, y: 2 });
    expect(wall.b).toEqual({ x: 5, y: 2 });
  });

  it('is empty for no suggestions', () => {
    expect(accept([])).toEqual([]);
  });
});
