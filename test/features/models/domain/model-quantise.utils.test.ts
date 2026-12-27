import { beforeEach, describe, expect, it } from 'vitest';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusKnotGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { exportGlb } from '@/features/cars/domain/car-optimise.utils';
import { parseModel } from '@/features/models/domain/model-load.utils';
import {
  quantiseGeometry,
  quantiseRoot,
  type Quantised,
} from '@/features/models/domain/model-quantise.utils';
import { stubFileReader } from './file-reader.fixture';

/** About 32 000 triangles with a smooth uv over 0..1 and a normal each. */
const knot = () => new TorusKnotGeometry(1.2, 0.35, 400, 40);
const SIDE = 2 * (1.2 + 0.35) + 0.2; // generous: the knot spans about 3.6 units

function decoded(q: Quantised, i: number): Vector3 {
  const p = q.geometry.getAttribute('position');
  return new Vector3(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(q.scale).add(q.origin);
}

describe('quantiseGeometry', () => {
  it('keeps every position within 1/32768 of the box diagonal and every uv within 1e-4', () => {
    const src = knot();
    const q = quantiseGeometry(src);
    src.computeBoundingBox();
    const diag = (src.boundingBox as { min: Vector3; max: Vector3 }).min.distanceTo(
      (src.boundingBox as { min: Vector3; max: Vector3 }).max,
    );
    const pos = src.getAttribute('position');
    const uv = src.getAttribute('uv');
    const uq = q.geometry.getAttribute('uv');
    let [worstPos, worstUv] = [0, 0];
    for (let i = 0; i < pos.count; i++) {
      const a = new Vector3().fromBufferAttribute(pos, i);
      worstPos = Math.max(worstPos, a.distanceTo(decoded(q, i)));
      worstUv = Math.max(
        worstUv,
        Math.abs(uv.getX(i) - uq.getX(i)),
        Math.abs(uv.getY(i) - uq.getY(i)),
      );
    }
    expect(worstPos).toBeLessThan(diag / 32768);
    expect(worstUv).toBeLessThan(1e-4);
  });

  it('writes 16 bit positions and uv, 8 bit normals and a 16 bit index, all normalized, and keeps the angle of a normal within a degree', () => {
    const src = knot();
    const { geometry } = quantiseGeometry(src);

    expect(geometry.getAttribute('position').array).toBeInstanceOf(Uint16Array);
    expect(geometry.getAttribute('position').normalized).toBe(true);
    expect(geometry.getAttribute('normal').array).toBeInstanceOf(Int8Array);
    expect(geometry.getAttribute('uv').array).toBeInstanceOf(Uint16Array);
    expect(geometry.getIndex()?.array).toBeInstanceOf(Uint16Array);
    const [a, b] = [src.getAttribute('normal'), geometry.getAttribute('normal')];
    let worst = 0;
    for (let i = 0; i < a.count; i++) {
      const [n1, n2] = [
        new Vector3().fromBufferAttribute(a, i),
        new Vector3().fromBufferAttribute(b, i).normalize(),
      ];
      worst = Math.max(worst, n1.angleTo(n2));
    }
    expect((worst * 180) / Math.PI).toBeLessThan(1);
  });

  it('keeps float uv for a tiling mesh and a 32 bit index past 65535 vertices', () => {
    const tiled = new PlaneGeometry(1, 1);
    tiled.setAttribute('uv', new BufferAttribute(Float32Array.from([0, 0, 4, 0, 0, 4, 4, 4]), 2));
    const big = new BufferGeometry();
    big.setAttribute('position', new BufferAttribute(new Float32Array(70000 * 3), 3));
    big.setIndex(new BufferAttribute(Uint32Array.from([0, 69999, 5]), 1));

    expect(quantiseGeometry(tiled).geometry.getAttribute('uv').array).toBeInstanceOf(Float32Array);
    expect(quantiseGeometry(big).geometry.getIndex()?.array).toBeInstanceOf(Uint32Array);
  });

  it('copes with a flat mesh (no extent on one axis)', () => {
    const q = quantiseGeometry(new PlaneGeometry(2, 1));

    expect(q.scale).toBe(2);
    expect(decoded(q, 0).z).toBe(0);
  });
});

describe('a quantised model through the exporter and the loader', () => {
  beforeEach(stubFileReader);

  it('declares KHR_mesh_quantization, reads back to the same box and positions, and is smaller', async () => {
    const material = new MeshStandardMaterial();
    const make = () => {
      const g = new Group();
      const m = new Mesh(knot(), material);
      m.position.set(0, 0, 0);
      g.add(m);
      return g;
    };
    const before = await exportGlb(make());
    const root = make();
    quantiseRoot(root);
    const after = await exportGlb(root);

    const json = JSON.parse(
      new TextDecoder().decode(new Uint8Array(after, 20, new DataView(after).getUint32(12, true))),
    );
    expect(json.extensionsRequired).toContain('KHR_mesh_quantization');
    expect(after.byteLength).toBeLessThan(before.byteLength * 0.7);

    const [a, b] = [await parseModel(before, 'glb'), await parseModel(after, 'glb')];
    expect(b.size.distanceTo(a.size)).toBeLessThan(SIDE / 32768);
    const [pa, pb] = [firstPositions(a.root), firstPositions(b.root)];
    expect(pb.length).toBe(pa.length);
    const diag = a.size.length();
    for (let i = 0; i < pa.length; i++) expect(pa[i].distanceTo(pb[i])).toBeLessThan(diag / 32768);
  });
});

/** World positions of the first mesh under `root`. */
function firstPositions(root: Object3D): Vector3[] {
  root.updateMatrixWorld(true);
  let mesh: Mesh | null = null;
  root.traverse((o) => {
    if (!mesh && o instanceof Mesh) mesh = o;
  });
  const m = mesh as Mesh | null;
  if (!m) return [];
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) =>
    new Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld),
  );
}
