import { describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type BatchedMesh,
  type Object3D,
} from 'three';
import { BatchRegistry, type BatchSpec } from '@/features/scene3d/domain/batch-registry.runtime';

const material = new MeshStandardMaterial();
const box = new BoxGeometry(1, 1, 1);
const ball = new SphereGeometry(0.5, 8, 6);
const spec = (over: Partial<BatchSpec> = {}): BatchSpec => ({
  geometry: box,
  material,
  local: null,
  castShadow: true,
  receiveShadow: true,
  colour: true,
  ...over,
});
const host = (r: BatchRegistry) => r.host.children as BatchedMesh[];
/** What a frame does: the scene updates its matrices, the host (its last child) then syncs. */
const frame = (root: Object3D, r: BatchRegistry) => {
  root.updateMatrixWorld(true);
  r.host.updateMatrixWorld(true);
};
const matrixOf = (mesh: BatchedMesh, id: number) => mesh.getMatrixAt(id, new Matrix4());
const visibleOf = (mesh: BatchedMesh, id: number) => mesh.getVisibleAt(id);

describe('BatchRegistry', () => {
  it('draws every piece with one material as one batched mesh', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const nodes = [0, 1, 2].map((i) => {
      const n = new Group();
      n.position.set(i, 0, 0);
      scene.add(n);
      return n;
    });
    nodes.forEach((n) => r.add(n, spec()));
    r.add(nodes[0], spec({ geometry: ball }));
    frame(scene, r);
    expect(r.chunkCount).toBe(1); // same material and attributes: one batch
    expect(r.entryCount).toBe(4);
    expect(host(r)).toHaveLength(1);
    expect(host(r)[0].castShadow).toBe(true);
    expect(host(r)[0].receiveShadow).toBe(true);
    expect(host(r)[0].raycast).toBeDefined();
  });

  it('puts a different material, shadow behaviour or attribute layout in its own batch', () => {
    const r = new BatchRegistry();
    const n = new Group();
    r.add(n, spec());
    r.add(n, spec({ material: new MeshStandardMaterial({ roughness: 0.3 }) }));
    r.add(n, spec({ material: new MeshStandardMaterial({ color: '#336699' }) })); // same look, other colour: the first batch
    r.add(n, spec({ castShadow: false }));
    const withExtra = new BoxGeometry(1, 1, 1);
    withExtra.setAttribute('pbrP', new BufferAttribute(new Float32Array(24 * 4), 4));
    r.add(n, spec({ geometry: withExtra }));
    frame(n, r);
    expect(r.chunkCount).toBe(4);
    expect(r.entryCount).toBe(5);
  });

  it('keeps each colour its own batch where the shader has no room for an instance colour sampler', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const n = new Group();
    scene.add(n);
    r.add(n, spec({ colour: false, material: new MeshStandardMaterial({ color: '#ff0000' }) }));
    r.add(n, spec({ colour: false, material: new MeshStandardMaterial({ color: '#00ff00' }) }));
    r.add(n, spec({ colour: false, material: new MeshStandardMaterial({ color: '#00ff00' }) }));
    frame(n, r);
    expect(r.chunkCount).toBe(2);
    const colours = host(r)
      .map((m) => (m.material as MeshStandardMaterial).color.getHex())
      .sort((a, b) => a - b);
    expect(colours).toEqual([0x00ff00, 0xff0000]);
  });

  it('gives each instance its own colour so one batch holds many paints of a look', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const a = new Group();
    const b = new Group();
    scene.add(a, b);
    r.add(a, spec({ material: new MeshStandardMaterial({ color: '#ff0000' }) }));
    r.add(b, spec({ material: new MeshStandardMaterial({ color: '#00ff00' }) }));
    frame(scene, r);
    expect(r.chunkCount).toBe(1);
    const mesh = host(r)[0];
    const c0 = mesh.getColorAt(0, new Color());
    const c1 = mesh.getColorAt(1, new Color());
    expect(c0.r).toBeGreaterThan(0.9);
    expect(c0.g).toBe(0);
    expect(c1.g).toBeGreaterThan(0.9);
    expect((mesh.material as MeshStandardMaterial).color.getHex()).toBe(0xffffff);
  });

  it('gives each instance the node world matrix times its local matrix', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const node = new Group();
    node.position.set(2, 0, 3);
    node.rotation.y = Math.PI / 2;
    node.scale.set(2, 1, 1);
    scene.add(node);
    const local = new Matrix4().makeTranslation(0, 0.5, 0);
    r.add(node, spec({ local }));
    r.add(node, spec({ geometry: ball }));
    frame(scene, r);
    const mesh = host(r)[0];
    const want = node.matrixWorld.clone().multiply(local);
    expect(matrixOf(mesh, 0).equals(want)).toBe(true);
    expect(matrixOf(mesh, 1).equals(node.matrixWorld)).toBe(true);
  });

  it('follows a moved item with one matrix write and leaves a still one alone', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const moving = new Group();
    const still = new Group();
    scene.add(moving, still);
    r.add(moving, spec());
    r.add(still, spec());
    frame(scene, r);
    const mesh = host(r)[0];
    const write = vi.spyOn(mesh, 'setMatrixAt');
    frame(scene, r);
    expect(write).not.toHaveBeenCalled(); // nothing moved: no write
    moving.position.set(4, 0, 0);
    frame(scene, r);
    expect(write).toHaveBeenCalledTimes(1);
    expect(matrixOf(mesh, 0).elements[12]).toBe(4);
  });

  it('does not mistake a matrix that float32 cannot hold for a moved item (no writes every frame)', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const node = new Group();
    node.position.set(0.1234567891, 1 / 3, 2.7182818284);
    node.scale.set(1 / 7, 1.1, 0.3);
    scene.add(node);
    r.add(node, spec());
    frame(scene, r);
    const write = vi.spyOn(host(r)[0], 'setMatrixAt');
    for (let i = 0; i < 5; i++) frame(scene, r);
    expect(write).not.toHaveBeenCalled();
  });

  it('hides the instances of a hidden storey and shows them again', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const storey = new Group();
    const node = new Group();
    storey.add(node);
    scene.add(storey);
    r.add(node, spec());
    frame(scene, r);
    const mesh = host(r)[0];
    expect(visibleOf(mesh, 0)).toBe(true);
    storey.visible = false;
    frame(scene, r);
    expect(visibleOf(mesh, 0)).toBe(false);
    storey.visible = true;
    frame(scene, r);
    expect(visibleOf(mesh, 0)).toBe(true);
  });

  it('removes a piece, frees a batch that is empty and keeps one that is not', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const a = new Group();
    const b = new Group();
    scene.add(a, b);
    const ha = r.add(a, spec());
    const hb = r.add(b, spec({ geometry: ball }));
    frame(scene, r);
    ha.remove();
    expect(r.entryCount).toBe(1);
    expect(r.chunkCount).toBe(1);
    ha.remove(); // twice is harmless
    hb.remove();
    expect(r.chunkCount).toBe(0);
    expect(host(r)).toHaveLength(0);
  });

  it('forgets a piece that was removed before it was ever placed', () => {
    const r = new BatchRegistry();
    const n = new Group();
    r.add(n, spec()).remove();
    frame(n, r);
    expect(r.chunkCount).toBe(0);
  });

  it('adds a piece later into the headroom of the existing batch, or a new one when it is full', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const n = new Group();
    scene.add(n);
    r.add(n, spec());
    frame(scene, r);
    expect(r.chunkCount).toBe(1);
    for (let i = 0; i < 10; i++) r.add(n, spec());
    frame(scene, r);
    expect(r.chunkCount).toBe(1); // room for 64 instances to start with
    for (let i = 0; i < 100; i++) r.add(n, spec());
    frame(scene, r);
    expect(r.chunkCount).toBe(2);
    expect(r.entryCount).toBe(111);
  });

  it('survives a dispose and a new mount (a development build mounts twice)', () => {
    const r = new BatchRegistry();
    const scene = new Group();
    const n = new Group();
    scene.add(n);
    const h = r.add(n, spec());
    frame(scene, r);
    r.dispose();
    expect(r.chunkCount).toBe(0);
    h.remove(); // an old handle is a no-op
    r.add(n, spec());
    frame(scene, r);
    expect(r.chunkCount).toBe(1);
    expect(host(r)[0].getVisibleAt(0)).toBe(true);
    void Vector3;
    void BufferGeometry;
  });

  it('asks for a frame when pieces come and go', () => {
    const r = new BatchRegistry();
    const wake = vi.fn();
    r.setOnChange(wake);
    const n = new Group();
    const h = r.add(n, spec());
    expect(wake).toHaveBeenCalledTimes(1);
    frame(n, r);
    h.remove();
    expect(wake).toHaveBeenCalledTimes(2);
  });
});
