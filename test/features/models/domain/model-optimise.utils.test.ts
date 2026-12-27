import { beforeEach, describe, expect, it, vi } from 'vitest';
import { countTriangles, exportGlb } from '@/features/cars/domain/car-optimise.utils';
import {
  BoxGeometry,
  BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';
import {
  optimiseModelFile,
  optimiseModelRoot,
} from '@/features/models/domain/model-optimise.utils';
import { glb } from './model-files.fixture';
import { atlasSheet, atlasSphere, uvMismatch } from './model-atlas.fixture';
import { cabinet, carcass, drawer, handle, screw, shelf } from './interior-cabinet.fixture';

// the exporter needs a browser (canvas, FileReader); the pipeline around it is what is tested here
vi.mock('@/features/cars/domain/car-optimise.utils', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  exportGlb: vi.fn(),
}));

const bufferOf = (u8: Uint8Array): ArrayBuffer => u8.slice().buffer;
/** One triangle, one draw call. */
const triangleFile = (over: Record<string, unknown> = {}) => bufferOf(glb(over));
/** `copies` nodes that all show the triangle mesh: `copies` triangles and draw calls. */
const manyTriangles = (copies: number) =>
  triangleFile({
    nodes: Array.from({ length: copies }, () => ({ mesh: 0 })),
    scenes: [{ nodes: Array.from({ length: copies }, (_, i) => i) }],
  });
const padded = (n: number) => triangleFile({ extras: { pad: 'x'.repeat(n) } });

describe('optimiseModelFile', () => {
  beforeEach(() => vi.mocked(exportGlb).mockReset());

  it('hands back the packed file with the numbers before and after, read from the files themselves', async () => {
    const packed = triangleFile();
    vi.mocked(exportGlb).mockResolvedValue(packed);
    const input = manyTriangles(5);

    const out = await optimiseModelFile(input, 'standard');

    expect(out.glb).toBe(packed);
    expect(out.before).toMatchObject({ triangles: 5, drawCalls: 5, fileBytes: input.byteLength });
    expect(out.after).toMatchObject({ triangles: 1, drawCalls: 1, fileBytes: packed.byteLength });
  });

  it('keeps the input when the result is a bigger file with nothing gained', async () => {
    const input = triangleFile();
    vi.mocked(exportGlb).mockResolvedValue(padded(200));

    const out = await optimiseModelFile(input, 'light');

    expect(out.glb).toBe(input);
    expect(out.after).toEqual(out.before);
  });

  it('never keeps a compressed input, even when the result is bigger with nothing gained: a stored model must not need the decoder', async () => {
    const compressed = triangleFile({
      extensionsUsed: ['EXT_meshopt_compression'],
      extensionsRequired: ['EXT_meshopt_compression'],
    });
    const bigger = padded(200);
    vi.mocked(exportGlb).mockResolvedValue(bigger);

    const out = await optimiseModelFile(compressed, 'light');

    expect(out.glb).toBe(bigger);
    expect(out.glb).not.toBe(compressed);
  });

  it('takes a bigger file when it draws less', async () => {
    const bigger = padded(2000);
    vi.mocked(exportGlb).mockResolvedValue(bigger);
    const input = manyTriangles(3);

    const out = await optimiseModelFile(input, 'light');

    expect(bigger.byteLength).toBeGreaterThan(input.byteLength);
    expect(out.glb).toBe(bigger);
    expect(out.after.drawCalls).toBe(1);
  });

  it('reports progress that only moves forward and ends at 1', async () => {
    vi.mocked(exportGlb).mockResolvedValue(triangleFile());
    const seen: number[] = [];

    await optimiseModelFile(manyTriangles(2), 'high', (f) => seen.push(f));

    expect(seen.at(-1)).toBe(1);
    expect(seen.every((f, i) => f >= 0 && f <= 1 && (i === 0 || f >= seen[i - 1]))).toBe(true);
  });

  it('says in plain words when the file is not a model or has nothing to draw', async () => {
    const text = new TextEncoder().encode('hello').buffer;
    const empty = triangleFile({ meshes: [{ primitives: [] }] });

    await expect(optimiseModelFile(text, 'light')).rejects.toThrow(
      'does not look like a 3D model file',
    );
    await expect(optimiseModelFile(empty, 'light')).rejects.toThrow('nothing to draw');
    expect(exportGlb).not.toHaveBeenCalled();
  });
});

describe('optimiseModelRoot options', () => {
  beforeEach(() => vi.mocked(exportGlb).mockReset().mockResolvedValue(new ArrayBuffer(8)));

  /** What the exporter was handed: the packed scene. */
  const packed = (): Object3D => vi.mocked(exportGlb).mock.calls[0][0];
  const nearTriangles = () => countTriangles(packed().getObjectByName('near') as Object3D);
  const closed = () => cabinet([...carcass(), ...drawer(), screw(), shelf(), handle()]);

  it('keeps every triangle of a closed cabinet by default and drops the hidden inside parts with interior', async () => {
    await optimiseModelRoot(closed(), 'high');
    const all = nearTriangles();
    vi.mocked(exportGlb).mockClear();

    await optimiseModelRoot(closed(), 'high', undefined, undefined, { interior: true });

    expect(all).toBe(countTriangles(closed()));
    expect(nearTriangles()).toBeLessThan(all);
    expect(nearTriangles()).toBeGreaterThan(0);
  });

  it('leaves a cabinet with an open front whole even with interior', async () => {
    const open = cabinet([...carcass(false), ...drawer(), screw(), shelf(), handle()]);

    await optimiseModelRoot(open, 'high', undefined, undefined, { interior: true });

    expect(nearTriangles()).toBe(countTriangles(open));
  });

  it('writes quantised vertex data unless quantise is false', async () => {
    const arrayOf = () => {
      let found: Mesh | undefined;
      packed().traverse((o) => {
        if (!found && o instanceof Mesh) found = o;
      });
      return found?.geometry.getAttribute('position').array;
    };

    await optimiseModelRoot(closed(), 'high');
    const quantised = arrayOf();
    vi.mocked(exportGlb).mockClear();
    await optimiseModelRoot(closed(), 'high', undefined, undefined, { quantise: false });

    expect(quantised).toBeInstanceOf(Uint16Array);
    expect(arrayOf()).toBeInstanceOf(Float32Array);
  });

  it('simplifies a curved mesh with the tuned settings to the same triangle count as the legacy ones, with other vertices', async () => {
    const make = () => {
      const g = new Group();
      g.add(new Mesh(new SphereGeometry(1, 128, 96), new MeshStandardMaterial()));
      return g;
    };
    await optimiseModelRoot(make(), 'light', undefined, undefined, { quantise: false });
    const [tunedTriangles, tuned] = [nearTriangles(), Array.from(firstPosition())];
    vi.mocked(exportGlb).mockClear();
    await optimiseModelRoot(make(), 'light', undefined, undefined, {
      quantise: false,
      legacySimplify: true,
    });

    expect(Math.abs(nearTriangles() - tunedTriangles)).toBeLessThan(0.02 * tunedTriangles);
    expect(tunedTriangles).toBeLessThan(4400);
    expect(Array.from(firstPosition())).not.toEqual(tuned);
  });

  it('writes only position, normal and uv, indexed and welded: tangent, second uv and colour are stripped and a split box shrinks to its 24 corners', async () => {
    const box = new BoxGeometry(1, 1, 1).toNonIndexed();
    const n = box.getAttribute('position').count;
    box.setAttribute('tangent', new BufferAttribute(new Float32Array(n * 4), 4));
    box.setAttribute('uv1', new BufferAttribute(new Float32Array(n * 2), 2));
    box.setAttribute('color', new BufferAttribute(new Float32Array(n * 3), 3));
    const root = new Group();
    root.add(new Mesh(box, new MeshStandardMaterial({ vertexColors: true })));

    await optimiseModelRoot(root, 'high');

    const meshes: Mesh[] = [];
    packed().traverse((o) => o instanceof Mesh && meshes.push(o));
    expect(meshes.length).toBeGreaterThan(0);
    for (const m of meshes) {
      expect(Object.keys(m.geometry.attributes).sort()).toEqual(['normal', 'position', 'uv']);
      expect(m.geometry.index).not.toBeNull();
      expect(m.geometry.getAttribute('position').count).toBe(24);
    }
  });

  function firstPosition() {
    let out: ArrayLike<number> = [];
    packed().traverse((o) => {
      if (o instanceof Mesh && !out.length) out = o.geometry.getAttribute('position').array;
    });
    return out;
  }
});

describe('the far level of a baked picture model', () => {
  beforeEach(() => vi.mocked(exportGlb).mockReset().mockResolvedValue(new ArrayBuffer(8)));

  const packed = () => vi.mocked(exportGlb).mock.calls[0][0];
  const level = (name: 'near' | 'far') => packed().getObjectByName(name);
  const geometryOf = (o: Object3D | undefined) => (o?.children[0] as Mesh).geometry;

  it('shows the picture where the near level shows it: the far level is not a position only guess of corners across the islands', async () => {
    await optimiseModelRoot(atlasSheet(40), 'light', undefined, undefined, { quantise: false });

    expect(countTriangles(level('far') as Object3D)).toBeLessThan(0.25 * 3200);
    expect(uvMismatch(geometryOf(level('far')), geometryOf(level('near')))).toBeLessThan(0.02);
  });

  it('leaves the far level out when it would not be clearly lighter than the near level: every tier then draws near', async () => {
    await optimiseModelRoot(atlasSphere(16), 'light', undefined, undefined, { quantise: false });

    expect(level('near')).toBeDefined();
    expect(level('far')).toBeUndefined();
  });

  it('keeps a far level that is much lighter than the near level', async () => {
    await optimiseModelRoot(atlasSphere(64), 'light', undefined, undefined, { quantise: false });

    const [near, far] = [
      countTriangles(level('near') as Object3D),
      countTriangles(level('far') as Object3D),
    ];
    expect(far).toBeLessThan(0.3 * near);
    expect(far).toBeGreaterThan(0);
  });
});
