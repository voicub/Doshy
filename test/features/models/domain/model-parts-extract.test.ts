import { Box3, Group, Mesh, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportGlb } from '@/features/cars/domain/car-optimise.utils';
import { detectParts } from '@/features/models/domain/model-parts-detect.utils';
import {
  buildPartObject,
  disposePartObject,
  extractParts,
  partsScene,
} from '@/features/models/domain/model-parts-extract.utils';
import { glb } from './model-files.fixture';
import {
  CARCASS,
  DOOR,
  SPARE,
  halves,
  meshOf,
  mergedCubes,
  placed,
  template,
} from './model-parts.fixture';

// the exporter needs a browser (canvas, FileReader); the optimiser around it runs for real
vi.mock('@/features/cars/domain/car-optimise.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  exportGlb: vi.fn(),
}));

/** Six cubes in a row, each a node with a carcass mesh (8 triangles) and a door mesh (4); the last one also has a spare material. */
function sixCubes() {
  const [sides, ends] = halves();
  const nodes = [0, 1, 2, 3, 4, 5].map((i) => {
    const node = placed(new Group(), 2 + i * 0.5, 0, `Cube_${i + 1}`);
    node.add(meshOf(sides, CARCASS, 'body'), meshOf(ends, i === 5 ? SPARE : DOOR, 'door'));
    return node;
  });
  return template(...nodes);
}

const meshes = (g: Group) => g.children.filter((c): c is Mesh => c instanceof Mesh);

describe('partsScene', () => {
  it('keeps only the chosen part: its meshes, materials and exactly its triangles', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    const scene = partsScene(root, d, ['p2']);

    const [body, door] = meshes(scene);
    expect(scene.children).toHaveLength(2);
    expect([body.material, door.material]).toEqual([CARCASS, DOOR]);
    expect([body.name, door.name]).toEqual(['body', 'door']);
    expect([body.geometry.getIndex()?.count, door.geometry.getIndex()?.count]).toEqual([24, 12]);
    // 8 triangles use 16 of the 24 vertices of the source cube, 4 use 8: unused vertices are not copied
    expect([
      body.geometry.getAttribute('position').count,
      door.geometry.getAttribute('position').count,
    ]).toEqual([16, 8]);
    expect(Object.keys(body.geometry.attributes).sort()).toEqual(['normal', 'position', 'uv']);
    expect(scene.children.every((c) => c.matrix.equals(new Group().matrix))).toBe(true);
    disposePartObject(scene);
  });

  it('bakes the world matrix into the positions (root space)', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    const scene = partsScene(root, d, ['p3']);

    const box = new Box3().setFromObject(scene);
    expect(box.min.x).toBeCloseTo(3 - 0.15);
    expect(box.max.x).toBeCloseTo(3 + 0.15);
    expect(box.getSize(new Vector3()).y).toBeCloseTo(0.3);
  });

  it('the chosen loose triangles only, and a mirrored node keeps its faces outward', async () => {
    const root = template(meshOf(mergedCubes([0, 1, 2]), CARCASS));
    const d = await detectParts(root);
    const scene = partsScene(root, d, ['p2']);
    const [mesh] = meshes(scene);

    expect(mesh.geometry.getIndex()?.count).toBe(36);
    expect(new Box3().setFromObject(scene).min.x).toBeCloseTo(0.85);

    const mirrored = template(
      placed(meshOf(mergedCubes([0]), CARCASS), 0, 0, 'a'),
      placed(meshOf(mergedCubes([2]), CARCASS), 0, 0, 'b'),
    );
    mirrored.children[0].children[0].scale.x = -1;
    const flipped = partsScene(mirrored, await detectParts(mirrored), ['p1']);
    const g = meshes(flipped)[0].geometry;
    const [pos, nor, idx] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()];
    let outward = 0;
    for (let t = 0; t < (idx?.count ?? 0); t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        new Vector3().fromBufferAttribute(pos, idx?.getX(t + k) ?? 0),
      );
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      outward += face.dot(new Vector3().fromBufferAttribute(nor, idx?.getX(t) ?? 0)) > 0 ? 1 : 0;
    }
    expect(outward).toBe(12);
  });

  it('refuses an id the model does not have', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    expect(() => partsScene(root, d, ['p99'])).toThrow(/no part p99/);
  });

  it('builds a preview object for one part, and putting the base on the floor (what parseModel does) gives y = 0', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    const object = buildPartObject(root, d, 'p6');
    const box = new Box3().setFromObject(object);
    const mid = box.getCenter(new Vector3());
    object.position.set(-mid.x, -box.min.y, -mid.z);
    object.updateMatrixWorld(true);

    const placedBox = new Box3().setFromObject(object);
    expect(placedBox.min.y).toBeCloseTo(0);
    expect(placedBox.getCenter(new Vector3()).x).toBeCloseTo(0);
    disposePartObject(object);
  });
});

describe('extractParts', () => {
  let exported: { materials: unknown[]; triangles: number; names: string[] } | null = null;
  beforeEach(() => {
    exported = null;
    vi.mocked(exportGlb).mockReset();
    vi.mocked(exportGlb).mockImplementation(async (root) => {
      const found: Mesh[] = [];
      root.traverse((o) => o instanceof Mesh && found.push(o));
      exported = {
        materials: [...new Set(found.map((m) => m.material))].map((m) =>
          Array.isArray(m) ? m[0].name : m.name,
        ),
        triangles: found.reduce((n, m) => n + (m.geometry.getIndex()?.count ?? 0) / 3, 0),
        names: [...new Set(root.children.map((c) => c.name))],
      };
      return glb().slice().buffer;
    });
  });

  it('runs the optimiser on the chosen part only: its materials, its size, the file it packed', async () => {
    const root = sixCubes();
    const d = await detectParts(root);
    const seen: number[] = [];

    const out = await extractParts(root, d, ['p2'], 'standard', (f) => seen.push(f));

    expect(out.size.x).toBeCloseTo(0.3);
    expect(out.size.y).toBeCloseTo(0.3);
    expect(out.triangles).toBe(1); // read from the (mock) packed file
    expect(new Set(exported?.materials)).toEqual(new Set(['carcass', 'door']));
    expect(exported?.names).toEqual(['near']); // a part this small has no far level that is lighter
    expect(seen.at(-1)).toBe(1);
  });

  it('drops the materials of parts that were not chosen', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    await extractParts(root, d, ['p6'], 'light');

    expect(new Set(exported?.materials)).toEqual(new Set(['carcass', 'spare']));
  });

  it('leaves the source model untouched and usable for the next piece', async () => {
    const root = sixCubes();
    const d = await detectParts(root);
    const before = meshOfNode(root).geometry.getAttribute('position').array.slice();

    await extractParts(root, d, ['p1'], 'standard');
    await extractParts(root, d, ['p4'], 'standard');

    expect(meshOfNode(root).geometry.getAttribute('position').array).toEqual(before);
    expect(d.parts[0].pieces[0].mesh.geometry.getAttribute('position').count).toBe(24);
  });

  it('refuses an empty choice', async () => {
    const root = sixCubes();
    const d = await detectParts(root);

    await expect(extractParts(root, d, [], 'standard')).rejects.toThrow(/at least one/);
  });
});

const meshOfNode = (root: Group): Mesh => {
  let found: Mesh | null = null;
  root.traverse((o) => {
    if (!found && o instanceof Mesh) found = o;
  });
  if (!found) throw new Error('no mesh');
  return found;
};
