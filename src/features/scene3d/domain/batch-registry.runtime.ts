import {
  BatchedMesh,
  Color,
  Group,
  Matrix4,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { batchKey } from './batch-eligible.utils';

/**
 * Draws many static pieces with a few draw calls: every registered piece becomes an instance of a `BatchedMesh` that holds all the pieces with its material
 * (one multi draw call per pass instead of one draw call per mesh per pass, shadow passes included). The scene graph stays the owner of where a piece is: each
 * piece names a `node` (an anchor group inside its item, or the mesh of a model copy) and an optional local matrix, and the host re-reads the node's world matrix
 * once per frame, after every item's matrix is current (the host is the last child of the scene part that holds the items, see `batch-scope.tsx`). A moved item
 * changes a few matrices, a still scene changes none: the per frame cost is one 16 number compare per node. Not for pieces somebody picks with the pointer (the
 * batch is not a pointer target), pieces with their own material clones, see-through or animated parts.
 */
export type BatchSpec = {
  geometry: BufferGeometry;
  material: Material;
  /** The piece's matrix relative to `node` (null: the node's world matrix is the piece's own). */
  local: Matrix4 | null;
  castShadow: boolean;
  receiveShadow: boolean;
  /** The batch carries this piece's colour per instance (`fitsInstanceColour`): pieces of one look and different colours then share a batch. False: its colour is part of the batch. */
  colour: boolean;
};

export type BatchHandle = { remove(): void };

/** The batch of one material: the BatchedMesh and what is left in it. */
type Chunk = {
  key: string;
  mesh: BatchedMesh;
  /** The batch's own material: the first piece's, with its colour white (each instance carries its colour). */
  look: Material;
  instancesLeft: number;
  verticesLeft: number;
  indicesLeft: number;
  live: number;
  geometries: Map<BufferGeometry, { id: number; refs: number }>;
};

type Entry = {
  node: Object3D;
  spec: BatchSpec;
  key: string;
  chunk: Chunk | null;
  instance: number;
  geometryId: number;
  removed: boolean;
};

/** Everything the registry knows about one node: its entries, the world matrix last copied and whether it was visible. */
type NodeState = { entries: Entry[]; world: Float64Array; visible: boolean; fresh: boolean };

const FIRST_INSTANCES = 64;
const FIRST_VERTICES = 4096;
const HEADROOM = 1.5;

const scratch = new Matrix4();
const white = new Color(1, 1, 1);

/** A clone of the material (white when instances carry the colour), keeping the shader patches a plain clone drops (the procedural mapping). */
function batchLook(material: Material, perInstance: boolean): Material {
  const look = material.clone();
  look.onBeforeCompile = material.onBeforeCompile;
  look.customProgramCacheKey = material.customProgramCacheKey;
  if (perInstance && 'color' in look && look.color instanceof Color) look.color.copy(white);
  return look;
}
/** The colour an instance carries: the piece's material colour (white for a material without one). */
const tint = (material: Material): Color =>
  'color' in material && material.color instanceof Color ? material.color : white;

const vertexCount = (g: BufferGeometry) => g.getAttribute('position').count;
const indexCount = (g: BufferGeometry) => g.getIndex()?.count ?? 0;

const differs = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return true;
  return false;
};

/** Is the node and every parent of it visible? (a hidden storey, a collapsed room group, a hidden detail group.) */
function shown(node: Object3D): boolean {
  for (let o: Object3D | null = node; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class BatchRegistry {
  readonly host: Group;
  private readonly chunks = new Map<string, Chunk[]>();
  private readonly nodes = new Map<Object3D, NodeState>();
  private pending: Entry[] = [];
  private onChange: () => void = () => undefined;

  constructor() {
    const sync = () => this.sync();
    this.host = new (class extends Group {
      override updateMatrixWorld(force?: boolean) {
        super.updateMatrixWorld(force);
        sync();
      }
    })();
    this.host.name = 'batch-host';
  }

  /** Called when something was added or removed, so a canvas that draws on demand draws once more. */
  setOnChange(fn: () => void) {
    this.onChange = fn;
  }

  /** Registers one piece. It is placed in a batch before the next frame; `remove` takes it out again (and frees a batch that became empty). */
  add(node: Object3D, spec: BatchSpec): BatchHandle {
    const entry: Entry = {
      node,
      spec,
      key: batchKey(spec.material, spec.geometry, spec.castShadow, spec.receiveShadow, spec.colour),
      chunk: null,
      instance: -1,
      geometryId: -1,
      removed: false,
    };
    this.pending.push(entry);
    let state = this.nodes.get(node);
    if (!state)
      this.nodes.set(
        node,
        (state = { entries: [], world: new Float64Array(16), visible: false, fresh: true }),
      );
    state.entries.push(entry);
    this.onChange();
    return { remove: () => this.drop(entry) };
  }

  get chunkCount(): number {
    let n = 0;
    for (const list of this.chunks.values()) n += list.length;
    return n;
  }

  get entryCount(): number {
    let n = 0;
    for (const s of this.nodes.values()) n += s.entries.length;
    return n;
  }

  /** Frees every batch and forgets every piece (their handles become no-ops). The registry stays usable: a development build mounts, unmounts and mounts again. */
  dispose() {
    for (const list of this.chunks.values()) for (const c of list) this.freeChunk(c);
    this.chunks.clear();
    for (const s of this.nodes.values()) for (const e of s.entries) e.removed = true;
    this.nodes.clear();
    this.pending = [];
  }

  private drop(entry: Entry) {
    if (entry.removed) return;
    entry.removed = true;
    const state = this.nodes.get(entry.node);
    if (state) {
      state.entries = state.entries.filter((e) => e !== entry);
      if (!state.entries.length) this.nodes.delete(entry.node);
    }
    const chunk = entry.chunk;
    if (!chunk) return; // still waiting: never placed
    chunk.mesh.deleteInstance(entry.instance);
    chunk.instancesLeft++;
    chunk.live--;
    const g = chunk.geometries.get(entry.spec.geometry);
    if (g && --g.refs === 0) {
      chunk.mesh.deleteGeometry(g.id);
      chunk.geometries.delete(entry.spec.geometry);
    }
    if (chunk.live === 0) this.retire(chunk);
    this.onChange();
  }

  private retire(chunk: Chunk) {
    const list = this.chunks.get(chunk.key) ?? [];
    const rest = list.filter((c) => c !== chunk);
    if (rest.length) this.chunks.set(chunk.key, rest);
    else this.chunks.delete(chunk.key);
    this.freeChunk(chunk);
  }

  private freeChunk(chunk: Chunk) {
    this.host.remove(chunk.mesh);
    chunk.mesh.dispose();
    chunk.look.dispose(); // the pictures belong to the pieces' own materials: only the clone goes
  }

  private chunkFor(entries: Entry[], newGeometries: BufferGeometry[]): Chunk {
    const key = entries[0].key;
    const instances = entries.length;
    const vertices = newGeometries.reduce((n, g) => n + vertexCount(g), 0);
    const indices = newGeometries.reduce((n, g) => n + indexCount(g), 0);
    for (const c of this.chunks.get(key) ?? [])
      if (c.instancesLeft >= instances && c.verticesLeft >= vertices && c.indicesLeft >= indices)
        return c;
    const look = batchLook(entries[0].spec.material, entries[0].spec.colour);
    const maxInstances = Math.max(FIRST_INSTANCES, Math.ceil(instances * HEADROOM));
    const maxVertices = Math.max(FIRST_VERTICES, Math.ceil(vertices * HEADROOM));
    const maxIndices = Math.max(FIRST_VERTICES * 2, Math.ceil(indices * HEADROOM));
    const mesh = new BatchedMesh(maxInstances, maxVertices, maxIndices, look);
    mesh.perObjectFrustumCulled = true;
    mesh.sortObjects = false; // opaque only: the depth buffer orders them, and sorting every pass would cost more than it saves
    mesh.frustumCulled = false; // each instance is culled by itself
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = entries[0].spec.castShadow;
    mesh.receiveShadow = entries[0].spec.receiveShadow;
    mesh.raycast = () => undefined; // a batch is never a pointer target: a piece somebody picks is not batched
    this.host.add(mesh);
    const chunk: Chunk = {
      key,
      mesh,
      look,
      instancesLeft: maxInstances,
      verticesLeft: maxVertices,
      indicesLeft: maxIndices,
      live: 0,
      geometries: new Map(),
    };
    this.chunks.set(key, [...(this.chunks.get(key) ?? []), chunk]);
    return chunk;
  }

  /** Places every waiting piece in a batch (grouped by key so a plan loading creates one batch per material, not one per piece). */
  private place() {
    const waiting = this.pending.filter((e) => !e.removed);
    this.pending = [];
    const byKey = new Map<string, Entry[]>();
    for (const e of waiting) byKey.set(e.key, [...(byKey.get(e.key) ?? []), e]);
    for (const entries of byKey.values()) {
      const known = new Set<BufferGeometry>();
      for (const c of this.chunks.get(entries[0].key) ?? [])
        for (const g of c.geometries.keys()) known.add(g);
      const fresh = [...new Set(entries.map((e) => e.spec.geometry))].filter((g) => !known.has(g));
      const chunk = this.chunkFor(entries, fresh);
      for (const e of entries) this.attach(chunk, e);
    }
  }

  private attach(chunk: Chunk, e: Entry) {
    const g = e.spec.geometry;
    let known = chunk.geometries.get(g);
    if (!known) {
      const id = chunk.mesh.addGeometry(g);
      known = { id, refs: 0 };
      chunk.geometries.set(g, known);
      chunk.verticesLeft -= vertexCount(g);
      chunk.indicesLeft -= indexCount(g);
    }
    known.refs++;
    e.chunk = chunk;
    e.geometryId = known.id;
    e.instance = chunk.mesh.addInstance(known.id);
    if (e.spec.colour) chunk.mesh.setColorAt(e.instance, tint(e.spec.material));
    chunk.instancesLeft--;
    chunk.live++;
    const state = this.nodes.get(e.node);
    if (state) state.fresh = true; // write its matrix even if the node did not move
  }

  /** Once per frame, after the item groups' matrices are current: place new pieces, then copy the matrices and visibility of nodes that changed. */
  sync() {
    if (this.pending.length) this.place();
    for (const [node, state] of this.nodes) {
      const visible = shown(node);
      const m = node.matrixWorld.elements;
      const moved = state.fresh || differs(m, state.world);
      if (!moved && visible === state.visible) continue;
      state.fresh = false;
      for (let i = 0; i < 16; i++) state.world[i] = m[i];
      for (const e of state.entries) {
        if (!e.chunk) continue;
        if (moved) {
          scratch.copy(node.matrixWorld);
          if (e.spec.local) scratch.multiply(e.spec.local);
          e.chunk.mesh.setMatrixAt(e.instance, scratch);
        }
        if (visible !== state.visible || moved) e.chunk.mesh.setVisibleAt(e.instance, visible);
      }
      state.visible = visible;
    }
  }
}
