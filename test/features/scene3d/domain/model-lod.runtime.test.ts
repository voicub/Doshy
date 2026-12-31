import { beforeEach, describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  OrthographicCamera,
  Vector3,
} from 'three';
import {
  lodReport,
  lodVersion,
  registerLod,
  updateLod,
  type LodView,
} from '@/features/scene3d/domain/model-lod.runtime';
import { TIER_LOD } from '@/features/scene3d/domain/screen-lod.utils';

const camera = (zoom: number) => {
  const c = new OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  c.position.set(0, 20, 0);
  c.lookAt(0, 0, 0);
  c.zoom = zoom;
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  return c;
};
const viewOf = (zoom: number): LodView => {
  const c = camera(zoom);
  const f = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse),
  );
  return { camera: { ortho: true, zoom }, eye: c.position.clone(), frustum: f };
};
const copy = (x = 0, over: { far?: boolean } = {}) => {
  const root = new Group();
  root.position.set(x, 0, 0);
  const near = new Group();
  const far = new Group();
  root.add(near);
  if (over.far !== false) root.add(far);
  root.updateMatrixWorld(true);
  const off = registerLod({
    modelId: 'alex',
    root,
    near,
    far: over.far === false ? null : far,
    center: new Vector3(0, 0.5, 0),
    radius: 0.5,
  });
  return { root, near, far, off };
};

describe('model level of detail', () => {
  let offs: (() => void)[] = [];
  beforeEach(() => {
    offs.forEach((o) => o());
    offs = [];
  });

  it('starts with the full level only, so a scene without the driver draws one level', () => {
    const c = copy();
    offs.push(c.off);
    expect(c.near.visible).toBe(true);
    expect(c.far.visible).toBe(false);
  });

  it('shows near when big, far when small, neither for a speck', () => {
    const c = copy();
    offs.push(c.off);
    // 1 m sphere: 200 px per metre is 200 px across, 50 is 50 px, 2 is 2 px
    updateLod(viewOf(200), TIER_LOD.medium);
    expect([c.near.visible, c.far.visible]).toEqual([true, false]);
    updateLod(viewOf(50), TIER_LOD.medium);
    expect([c.near.visible, c.far.visible]).toEqual([false, true]);
    updateLod(viewOf(2), TIER_LOD.medium);
    expect([c.near.visible, c.far.visible]).toEqual([false, false]);
  });

  it('does not flip a piece sitting on a border when the view eases a little', () => {
    const c = copy();
    offs.push(c.off);
    updateLod(viewOf(200), TIER_LOD.medium);
    updateLod(viewOf(89), TIER_LOD.medium); // just under 90 px: far
    expect(c.far.visible).toBe(true);
    updateLod(viewOf(95), TIER_LOD.medium); // back over, inside the margin: still far
    expect(c.far.visible).toBe(true);
    updateLod(viewOf(120), TIER_LOD.medium);
    expect(c.near.visible).toBe(true);
  });

  it('keeps a model with no far level at near until it is a speck', () => {
    const c = copy(0, { far: false });
    offs.push(c.off);
    updateLod(viewOf(20), TIER_LOD.medium);
    expect(c.near.visible).toBe(true);
    updateLod(viewOf(2), TIER_LOD.medium);
    expect(c.near.visible).toBe(false);
  });

  it('draws a copy that has only a far group (Eco and Low take the near one out) and hides it for a speck', () => {
    const root = new Group();
    const far = new Group();
    root.add(far);
    root.updateMatrixWorld(true);
    offs.push(
      registerLod({
        modelId: 'alex',
        root,
        near: null,
        far,
        center: new Vector3(0, 0.5, 0),
        radius: 0.5,
      }),
    );
    expect(far.visible).toBe(true);
    updateLod(viewOf(500), TIER_LOD.eco);
    expect(far.visible).toBe(true);
    updateLod(viewOf(100), TIER_LOD.medium);
    expect(far.visible).toBe(true);
    updateLod(viewOf(2), TIER_LOD.eco);
    expect(far.visible).toBe(false);
  });

  it('draws the far level always on Eco', () => {
    const c = copy();
    offs.push(c.off);
    updateLod(viewOf(500), TIER_LOD.eco);
    expect([c.near.visible, c.far.visible]).toEqual([false, true]);
  });

  it('reports on screen or not, and a hidden storey as not drawn', () => {
    const c = copy();
    const away = copy(50); // far outside the 20 m wide view
    offs.push(c.off, away.off);
    const parent = new Group();
    parent.add(c.root);
    updateLod(viewOf(100), TIER_LOD.medium);
    const shown = lodReport().map((r) => r.shown);
    expect(shown).toEqual([true, false]);
    parent.visible = false;
    updateLod(viewOf(100), TIER_LOD.medium);
    expect(lodReport()[0].shown).toBe(false);
  });

  it('says when something came or went, and returns whether anything changed', () => {
    const v = lodVersion();
    const c = copy();
    expect(lodVersion()).toBe(v + 1);
    expect(updateLod(viewOf(200), TIER_LOD.medium)).toBe(false); // nothing changed: near, shown
    expect(updateLod(viewOf(50), TIER_LOD.medium)).toBe(true);
    c.off();
    expect(lodVersion()).toBe(v + 2);
    expect(lodReport()).toHaveLength(0);
  });

  describe('glass that refracts', () => {
    const glassCopy = (id: string, pane: MeshPhysicalMaterial, x = 0) => {
      const root = new Group();
      root.position.set(x, 0, 0);
      const near = new Group();
      near.add(new Mesh(new BoxGeometry(), pane));
      root.add(near);
      root.updateMatrixWorld(true);
      const off = registerLod({
        modelId: id,
        root,
        near,
        far: null,
        center: new Vector3(0, 0.5, 0),
        radius: 0.5,
      });
      offs.push(off);
      return root;
    };

    it('is plain see-through glass until the model is big on the screen, and back when it shrinks', () => {
      const pane = new MeshPhysicalMaterial({ transmission: 1 });
      glassCopy('washer', pane);
      expect(updateLod(viewOf(100), TIER_LOD.high)).toBe(true); // 100 px: plain
      expect(pane.transmission).toBe(0);
      expect(pane.transparent).toBe(true);
      updateLod(viewOf(250), TIER_LOD.high); // over the size, inside the margin: still plain
      expect(pane.transmission).toBe(0);
      updateLod(viewOf(300), TIER_LOD.high); // 300 px across: refracts
      expect(pane.transmission).toBe(1);
      expect(pane.transparent).toBe(false);
      updateLod(viewOf(150), TIER_LOD.high);
      expect(pane.transmission).toBe(0);
    });

    it('is decided by the biggest copy, which shares its material with the others', () => {
      const pane = new MeshPhysicalMaterial({ transmission: 1 });
      glassCopy('washer', pane, 0);
      glassCopy('washer', pane, 50); // outside the view: does not count
      updateLod(viewOf(100), TIER_LOD.ultra);
      expect(pane.transmission).toBe(0);
      updateLod(viewOf(250), TIER_LOD.ultra);
      expect(pane.transmission).toBe(1);
    });

    it('stays plain on the tiers without refraction, however close', () => {
      const pane = new MeshPhysicalMaterial({ transmission: 1 });
      glassCopy('washer', pane);
      updateLod(viewOf(900), TIER_LOD.medium);
      expect(pane.transmission).toBe(0);
    });

    it('leaves a model without glass alone', () => {
      const plain = new MeshPhysicalMaterial({ transmission: 0 });
      glassCopy('shelf', plain);
      expect(updateLod(viewOf(200), TIER_LOD.high)).toBe(false);
      expect(plain.transparent).toBe(false);
    });
  });
});
