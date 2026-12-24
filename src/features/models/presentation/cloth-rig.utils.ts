import {
  BufferAttribute,
  type InterleavedBufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Matrix4,
  Mesh,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three';
import {
  acrossOf,
  bindVertices,
  writeVertices,
  type MeshBind,
  type MeshRest,
} from '@/features/models/domain/cloth-bind.utils';
import { sideOf, type ClothSide } from '@/features/models/domain/cloth-pose.utils';
import {
  createCloth,
  displacements,
  type ClothConfig,
  type ClothSim,
} from '@/features/models/domain/cloth-sim.utils';
import type { ClothGather } from '@/features/models/domain/cloth.model';

/**
 * Turns a placed copy of an imported model into something the cloth solver can carry: every mesh gets its own position (and normal) buffers, so the shared template and the other
 * copies stay as imported, and a binding of its vertices to the grid. Built once when a curtain first shows (or when the tier's grid or the piece's size changes); the bindings
 * are not stored with the model (they cost a few milliseconds for a 20k vertex curtain and depend on the grid and the piece's size).
 */
type RigMesh = {
  mesh: Mesh;
  original: BufferGeometry;
  geometry: BufferGeometry;
  bind: MeshBind;
  rest: MeshRest;
  out: Float32Array;
  nrmOut: Float32Array | null;
  pos: BufferAttribute;
  nrm: BufferAttribute | null;
};

export type ClothRig = {
  sim: ClothSim;
  meshes: RigMesh[];
  disp: Float32Array;
  side: ClothSide;
  /** Template space to cloth space (the piece's metres): the nudge of a tap uses it. */
  scale: Vector3;
  dispose: () => void;
};

const MAX_VERTS = 120_000; // a mesh with more than this is not worth moving on the processor

function copyOf(a: BufferAttribute | InterleavedBufferAttribute, n: number): Float32Array {
  const out = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    out[v * 3] = a.getX(v);
    out[v * 3 + 1] = a.getY(v);
    out[v * 3 + 2] = a.getZ(v);
  }
  return out;
}

/** Row major 3x3 from a Matrix4's linear part (`transpose` for the matrix of normals). */
function linear(m: Matrix4, transpose: boolean): number[] {
  const e = m.elements; // column major
  const rows = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
  return transpose
    ? [rows[0], rows[3], rows[6], rows[1], rows[4], rows[7], rows[2], rows[5], rows[8]]
    : rows;
}

type Found = {
  mesh: Mesh;
  local: Float32Array;
  nrm: Float32Array | null;
  cloth: Float32Array;
  T: Matrix4;
};

function collect(
  copy: Object3D,
  native: Vector3,
  dims: { w: number; h: number; d: number },
): Found[] {
  copy.updateMatrixWorld(true);
  const inv = copy.matrixWorld.clone().invert();
  const scale = new Matrix4().makeScale(dims.w / native.x, dims.h / native.y, dims.d / native.z);
  const found: Found[] = [];
  copy.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof SkinnedMesh) return;
    const geo = o.geometry;
    const at = geo.getAttribute('position');
    if (!at || at.count === 0 || at.count > MAX_VERTS) return;
    const T = new Matrix4().multiplyMatrices(
      scale,
      new Matrix4().multiplyMatrices(inv, o.matrixWorld),
    );
    const local = copyOf(at, at.count);
    const cloth = new Float32Array(local.length);
    const p = new Vector3();
    for (let v = 0; v < at.count; v++) {
      p.set(local[v * 3], local[v * 3 + 1], local[v * 3 + 2]).applyMatrix4(T);
      cloth[v * 3] = p.x;
      cloth[v * 3 + 1] = p.y;
      cloth[v * 3 + 2] = p.z;
    }
    const n = geo.getAttribute('normal');
    found.push({
      mesh: o,
      local,
      nrm: n ? copyOf(n, at.count) : null,
      cloth,
      T,
    });
  });
  return found;
}

/** A geometry that shares the index and every attribute with `src` except position and normal, which are new buffers the solver writes. */
function privateGeometry(
  src: BufferGeometry,
  pos: BufferAttribute,
  nrm: BufferAttribute | null,
): BufferGeometry {
  const g = new BufferGeometry();
  g.setIndex(src.index);
  for (const name of Object.keys(src.attributes)) g.setAttribute(name, src.attributes[name]);
  g.setAttribute('position', pos);
  if (nrm) g.setAttribute('normal', nrm);
  for (const grp of src.groups) g.addGroup(grp.start, grp.count, grp.materialIndex);
  g.drawRange.start = src.drawRange.start;
  g.drawRange.count = src.drawRange.count;
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius *= 1.3; // folds and sway stay inside it: picking still finds the cloth
  return g;
}

export type RigInput = {
  copy: Object3D;
  native: Vector3;
  dims: { w: number; h: number; d: number };
  gather: ClothGather;
  /** The solver settings except the side, which is read from the mesh when the gather is automatic. */
  config: (side: ClothSide) => ClothConfig;
};

/** Null when the copy has no mesh the solver can carry. */
export function buildRig(i: RigInput): ClothRig | null {
  const found = collect(i.copy, i.native, i.dims);
  if (!found.length) return null;
  const all = new Float32Array(found.reduce((s, f) => s + f.cloth.length, 0));
  let at = 0;
  for (const f of found) {
    all.set(f.cloth, at);
    at += f.cloth.length;
  }
  const side = sideOf(i.gather, acrossOf(all, i.dims.w));
  const sim = createCloth(i.config(side));
  const grid = { nx: sim.cfg.nx, ny: sim.cfg.ny, w: i.dims.w, h: i.dims.h, side };
  const meshes = found.map((f): RigMesh => {
    const inverse = f.T.clone().invert();
    const out = f.local.slice();
    const nrmOut = f.nrm ? f.nrm.slice() : null;
    const pos = new BufferAttribute(out, 3).setUsage(DynamicDrawUsage);
    const nrm = nrmOut ? new BufferAttribute(nrmOut, 3).setUsage(DynamicDrawUsage) : null;
    const original = f.mesh.geometry;
    const geometry = privateGeometry(original, pos, nrm);
    f.mesh.geometry = geometry;
    f.mesh.frustumCulled = false; // the cloth moves outside the rest bounds; the cull test would use stale ones
    return {
      mesh: f.mesh,
      original,
      geometry,
      bind: bindVertices(f.cloth, grid),
      rest: {
        pos: f.local,
        nrm: f.nrm,
        fromSim: linear(inverse, false),
        normal: linear(f.T, true),
      },
      out,
      nrmOut,
      pos,
      nrm,
    };
  });
  const scale = new Vector3(i.dims.w / i.native.x, i.dims.h / i.native.y, i.dims.d / i.native.z);
  return {
    sim,
    meshes,
    disp: new Float32Array(sim.n * 3),
    side,
    scale,
    dispose: () => {
      for (const m of meshes) {
        m.mesh.geometry = m.original;
        m.geometry.dispose();
      }
    },
  };
}

/** Writes the cloth's current shape into every mesh's buffers and marks them for upload. */
export function writeRig(rig: ClothRig): void {
  displacements(rig.sim, rig.disp);
  for (const m of rig.meshes) {
    writeVertices(m.bind, m.rest, rig.sim, rig.disp, rig.sim.open, m.out, m.nrmOut);
    m.pos.needsUpdate = true;
    if (m.nrm) m.nrm.needsUpdate = true;
  }
}
