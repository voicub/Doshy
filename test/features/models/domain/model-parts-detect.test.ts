import { BoxGeometry, Group, Mesh, SkinnedMesh, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { detectParts } from '@/features/models/domain/model-parts-detect.utils';
import {
  CARCASS,
  DOOR,
  SPARE,
  cubeGeometry,
  halves,
  meshOf,
  mergedCubes,
  moved,
  nearGroup,
  placed,
  template,
} from './model-parts.fixture';

const mergeAll = (gs: BufferGeometry[]) => {
  const merged = mergeGeometries(gs);
  if (!merged) throw new Error('nothing merged');
  return merged;
};
const mergedHalves = (half: BufferGeometry, xs: number[]) =>
  mergeAll(xs.map((x) => moved(half, x)));
const ROW = [0, 0.5, 1, 1.5, 2, 2.5];
const cubeNodes = (own: boolean) =>
  ROW.map((x, i) =>
    placed(
      meshOf(own ? cubeGeometry(0.2 + i * 0.05) : cubeGeometry(), CARCASS),
      x,
      0,
      `Cube_${i + 1}`,
    ),
  );

describe('detectParts: node hierarchy', () => {
  it('six nodes sharing one mesh are six parts of one group', async () => {
    const shared = cubeGeometry();
    const nodes = ROW.map((x, i) => placed(new Mesh(shared, CARCASS), x, 0, `Cube_${i + 1}`));

    const d = await detectParts(template(...nodes));

    expect(d.source).toBe('nodes');
    expect(d.parts).toHaveLength(6);
    expect(new Set(d.parts.map((p) => p.group)).size).toBe(1);
    expect(d.parts.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
    expect(d.reason).toBeUndefined();
    expect(d.triangles).toBe(72);
  });

  it('six nodes with their own meshes keep the node names, and different sizes are different groups', async () => {
    const d = await detectParts(template(...cubeNodes(true)));

    expect(d.parts.map((p) => p.name)).toEqual([
      'Cube 1',
      'Cube 2',
      'Cube 3',
      'Cube 4',
      'Cube 5',
      'Cube 6',
    ]);
    expect(new Set(d.parts.map((p) => p.group)).size).toBe(6);
    expect(d.parts[0].size.x).toBeCloseTo(0.2);
    expect(d.parts[1].min[0]).toBeCloseTo(0.5 - 0.125);
  });

  it('own meshes of the same triangle count and size share a group; unnamed nodes are numbered', async () => {
    const nodes = ROW.map((x) => placed(meshOf(cubeGeometry(), CARCASS), x));

    const d = await detectParts(template(...nodes));

    expect(new Set(d.parts.map((p) => p.group)).size).toBe(1);
    expect(d.parts.map((p) => p.name)).toEqual([
      'Part 1',
      'Part 2',
      'Part 3',
      'Part 4',
      'Part 5',
      'Part 6',
    ]);
  });

  it('looks through wrapper nodes (Sketchfab_model > root > cubes)', async () => {
    const inner = new Group();
    inner.name = 'root';
    inner.add(...cubeNodes(false));
    const outer = new Group();
    outer.name = 'Sketchfab_model';
    outer.add(inner);

    const d = await detectParts(template(outer));

    expect(d.source).toBe('nodes');
    expect(d.parts).toHaveLength(6);
    expect(d.parts[0].name).toBe('Cube 1');
  });

  it('a node with several meshes is one part, with all its triangles', async () => {
    const [sides, ends] = halves();
    const cube = (x: number, name: string) => {
      const g = placed(new Group(), x, 0, name);
      g.add(meshOf(sides, CARCASS), meshOf(ends, DOOR));
      return g;
    };

    const d = await detectParts(template(cube(0, 'Left'), cube(1, 'Right')));

    expect(d.parts.map((p) => [p.name, p.triangles, p.pieces.length])).toEqual([
      ['Left', 12, 2],
      ['Right', 12, 2],
    ]);
    expect(d.parts[0].group).toBe(d.parts[1].group);
  });

  it('the bounds are in root space (parent transforms included)', async () => {
    const holder = placed(new Group(), 3, 2, 'holder');
    holder.scale.set(2, 2, 2);
    const a = placed(meshOf(cubeGeometry(0.5), CARCASS), 0.5, 0, 'a');
    const b = placed(meshOf(cubeGeometry(0.5), CARCASS), -0.5, 0, 'b');
    holder.add(a, b);

    const d = await detectParts(
      template(holder, placed(meshOf(cubeGeometry(), CARCASS), -4, 0, 'c')),
    );

    // holder is one part (own subtree); the cube c is the other
    const part = d.parts.find((p) => p.name === 'holder');
    expect(part?.min[0]).toBeCloseTo(3 - 1.5);
    expect(part?.max[0]).toBeCloseTo(3 + 1.5);
    expect(part?.size.x).toBeCloseTo(3);
  });
});

describe('detectParts: loose parts', () => {
  it('six cubes merged into one mesh are six loose parts of one group, left to right', async () => {
    const xs = [2.5, 0, 1.5, 0.5, 2, 1]; // built out of order on purpose
    const d = await detectParts(template(meshOf(mergedCubes(xs), CARCASS)));

    expect(d.source).toBe('loose');
    expect(d.parts).toHaveLength(6);
    d.parts.forEach((p, i) => expect(p.min[0]).toBeCloseTo(i * 0.5 - 0.15));
    expect(new Set(d.parts.map((p) => p.group)).size).toBe(1);
    expect(d.parts.every((p) => p.triangles === 12 && p.pieces[0].tris?.length === 12)).toBe(true);
    expect(d.parts.map((p) => p.name)).toEqual([
      'Part 1',
      'Part 2',
      'Part 3',
      'Part 4',
      'Part 5',
      'Part 6',
    ]);
    expect(d.coarse).toBe(false);
  });

  it('numbers a grid front to back inside each column', async () => {
    const d = await detectParts(
      template(meshOf(mergedCubes([0, 1]), CARCASS), meshOf(moved(cubeGeometry(), 0, 1), CARCASS)),
    );

    // columns x = 0 (two cubes: z = 0 and z = 1) and x = 1 (one cube): the cube at z = 1 is nearer the front
    expect(
      d.parts.map((p) => [Math.round(p.min[0] + 0.15) + 0, Math.round(p.min[2] + 0.15) + 0]),
    ).toEqual([
      [0, 1],
      [0, 0],
      [1, 0],
    ]);
  });

  it('a part with faces in two meshes (merged per material) stays one part', async () => {
    const [sides, ends] = halves();
    const xs = ROW;
    const carcass = meshOf(mergedHalves(sides, xs), CARCASS);
    const door = meshOf(mergedHalves(ends, xs), DOOR);

    const d = await detectParts(nearGroup(carcass, door));

    expect(d.source).toBe('loose');
    expect(d.parts).toHaveLength(6);
    for (const p of d.parts) {
      expect(p.triangles).toBe(12);
      expect(p.pieces.map((x) => [x.mesh.material, x.tris?.length])).toEqual([
        [CARCASS, 8],
        [DOOR, 4],
      ]);
    }
  });

  it('a single solid cube says so and is one part', async () => {
    const d = await detectParts(template(meshOf(cubeGeometry(), CARCASS)));

    expect(d.parts).toHaveLength(1);
    expect(d.reason).toBe('This model is one solid object, so there is nothing to split.');
    expect(d.triangles).toBe(12);
  });

  it('a model with nothing to draw has no parts and says so', async () => {
    const d = await detectParts(template(new Group()));

    expect(d.parts).toEqual([]);
    expect(d.reason).toMatch(/nothing/);
  });

  it('folds a stray sliver into the nearest bigger part', async () => {
    const big = (x: number) => moved(new BoxGeometry(1, 1, 1, 10, 10, 10), x);
    const sliver = moved(new BoxGeometry(0.005, 0.005, 0.005), 3.6); // nearest to the cube at x = 3
    const geo = [big(0), big(1.5), big(3), sliver];

    const d = await detectParts(template(meshOf(mergeAll(geo), CARCASS)));

    expect(d.parts).toHaveLength(3);
    expect(d.parts.map((p) => p.triangles)).toEqual([1200, 1200, 1212]);
    expect(d.parts[2].max[0]).toBeGreaterThan(3.55);
  });

  it('caps the number of parts and says so', async () => {
    const xs = Array.from({ length: 250 }, (_, i) => i * 0.2);

    const d = await detectParts(template(meshOf(mergedCubes(xs, 0.1), CARCASS)));

    expect(d.parts).toHaveLength(200);
    expect(d.triangles).toBe(3000);
    expect(d.reason).toMatch(/more than 200/);
  });

  it('animated meshes only split by nodes', async () => {
    const skinned = () => new SkinnedMesh(cubeGeometry(), CARCASS);

    const one = await detectParts(template(skinned()));
    const two = await detectParts(
      template(placed(skinned(), 0, 0, 'a'), placed(skinned(), 1, 0, 'b')),
    );

    expect(one.parts).toEqual([]);
    expect(one.reason).toMatch(/animated/);
    expect(two.source).toBe('nodes');
    expect(two.parts).toHaveLength(2);
  });

  it('a material not in the near group is not in the parts', async () => {
    const root = nearGroup(meshOf(mergedCubes([0, 1]), CARCASS));
    const far = new Group();
    far.name = 'far';
    far.add(meshOf(cubeGeometry(), SPARE));
    root.add(far);

    const d = await detectParts(root);

    expect(d.parts).toHaveLength(2);
    expect(d.parts.every((p) => p.pieces.every((x) => x.mesh.material === CARCASS))).toBe(true);
  });
});

describe('detectParts: running', () => {
  it('rejects when the signal is aborted', async () => {
    const abort = new AbortController();
    abort.abort();

    await expect(
      detectParts(template(meshOf(mergedCubes(ROW), CARCASS)), { signal: abort.signal }),
    ).rejects.toThrow();
  });

  it('reports progress that ends at 1, and works when it yields all the time', async () => {
    const seen: number[] = [];

    const d = await detectParts(template(meshOf(mergedCubes(ROW), CARCASS)), {
      budgetMs: 0,
      onProgress: (f) => seen.push(f),
    });

    expect(d.parts).toHaveLength(6);
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((f, i) => i === 0 || f >= seen[i - 1])).toBe(true);
  });

  it('finds 50 cubes in a 100 000 triangle mesh quickly', async () => {
    const xs = Array.from({ length: 50 }, (_, i) => i * 1.5);
    const root = template(meshOf(mergedCubes(xs, 1, 13), CARCASS));

    const from = performance.now();
    const d = await detectParts(root);
    const ms = performance.now() - from;

    expect(d.triangles).toBe(50 * 2028);
    expect(d.parts).toHaveLength(50);
    expect(d.coarse).toBe(false);
    expect(ms).toBeLessThan(5000);
  });

  it('marks models over 200 000 triangles as coarse', async () => {
    const d = await detectParts(template(meshOf(new BoxGeometry(1, 1, 1, 130, 130, 130), CARCASS)));

    expect(d.coarse).toBe(true);
    expect(d.parts).toHaveLength(1);
  });
});
