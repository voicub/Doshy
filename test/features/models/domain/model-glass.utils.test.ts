import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from 'three';
import { settleGlass } from '@/features/models/domain/model-glass.utils';
import { setTemplateAnisotropy } from '@/features/models/domain/model-load.utils';

const scene = () => {
  const pane = new MeshPhysicalMaterial({ transmission: 1, roughness: 0.05, color: '#aaccdd' });
  const wood = new MeshStandardMaterial({ color: '#c9a26b' });
  const root = new Group();
  root.add(
    new Mesh(new BoxGeometry(), pane),
    new Mesh(new BoxGeometry(), wood),
    new Mesh(new BoxGeometry(), pane),
  );
  return { root, pane, wood };
};

describe('settleGlass', () => {
  it('turns refracting glass into plain see-through glass, once, for every mesh that shares it', () => {
    const { root, pane, wood } = scene();
    expect(settleGlass(root, false)).toBe(1);
    expect(pane.transmission).toBe(0);
    expect(pane.transparent).toBe(true);
    expect(pane.opacity).toBeLessThanOrEqual(0.3);
    expect(pane.depthWrite).toBe(false);
    expect(pane.roughness).toBe(0.05); // the shine stays
    expect(wood.transparent).toBe(false);
    expect(settleGlass(root, false)).toBe(0); // idempotent
  });

  it('gives the transmission back when the tier can pay for it', () => {
    const { root, pane } = scene();
    settleGlass(root, false);
    expect(settleGlass(root, true)).toBe(1);
    expect(pane.transmission).toBe(1);
    expect(pane.transparent).toBe(false);
    expect(pane.opacity).toBe(1);
    expect(pane.depthWrite).toBe(true);
    expect(settleGlass(root, true)).toBe(0);
  });

  it('leaves a scene without glass alone either way', () => {
    const { wood } = scene();
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), wood));
    expect(settleGlass(root, false)).toBe(0);
    expect(settleGlass(root, true)).toBe(0);
  });
});

describe('setTemplateAnisotropy', () => {
  it('sets every picture once, shared pictures counted once', () => {
    const shared = new Texture();
    const a = new MeshStandardMaterial({ map: shared, roughnessMap: new Texture() });
    const b = new MeshStandardMaterial({ map: shared });
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(), a), new Mesh(new BoxGeometry(), b));
    const tpl = { root, size: new Vector3(1, 1, 1) };
    expect(setTemplateAnisotropy(tpl, 8)).toBe(2);
    expect(shared.anisotropy).toBe(8);
    expect(setTemplateAnisotropy(tpl, 8)).toBe(0);
  });
});
