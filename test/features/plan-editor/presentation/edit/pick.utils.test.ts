import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, OrthographicCamera, Raycaster, Vector3 } from 'three';
import { aim, pickAll, readPick } from '@/features/plan-editor/presentation/edit/pick.utils';

const box = (x: number, z: number, userData: Record<string, unknown>) => {
  const m = new Mesh(new BoxGeometry(1, 1, 1));
  m.position.set(x, 0.5, z);
  m.userData = userData;
  return m;
};

describe('readPick', () => {
  it('reads the target a proxy mesh carries', () => {
    expect(readPick({ type: 'item', id: 'a' })).toEqual({ type: 'item', id: 'a' });
    expect(readPick({ type: 'room', id: 'r1', extra: 1 })).toEqual({ type: 'room', id: 'r1' });
  });

  it('is null for a mesh that carries none or something malformed', () => {
    expect(readPick(undefined)).toBeNull();
    expect(readPick({})).toBeNull();
    expect(readPick({ type: 'item' })).toBeNull();
    expect(readPick({ type: 'item', id: 3 })).toBeNull();
    expect(readPick({ type: 'furniture', id: 'a' })).toBeNull();
  });
});

describe('aim', () => {
  const dom = {
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 200, height: 100 }),
  } as HTMLElement;
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(0, 10, 0);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);

  it('maps the pointer inside the canvas box to the ray through that point', () => {
    const ray = aim(new Raycaster(), cam, dom, 200, 100); // the middle of the box
    expect(ray.ray.origin.x).toBeCloseTo(0);
    expect(ray.ray.origin.z).toBeCloseTo(0);
    expect(ray.ray.direction.y).toBeCloseTo(-1);
  });

  it('puts the box corners at the camera frustum corners', () => {
    const ray = aim(new Raycaster(), cam, dom, 300, 150); // bottom right
    expect(ray.ray.origin.x).toBeCloseTo(1);
    expect(ray.ray.origin.z).toBeCloseTo(1);
  });
});

describe('pickAll', () => {
  const down = () => {
    const r = new Raycaster();
    r.set(new Vector3(0, 5, 0), new Vector3(0, -1, 0));
    return r;
  };

  it('is empty without a group', () => {
    expect(pickAll(down(), null)).toEqual([]);
  });

  it('lists each target once, nearest to the camera first, ignoring meshes with no pick', () => {
    const g = new Group();
    const far = box(0, 0, { type: 'room', id: 'r' });
    far.position.y = 0.1;
    const near = box(0, 0, { type: 'item', id: 'i' });
    near.position.y = 2;
    const second = box(0, 0, { type: 'item', id: 'i' }); // same target again: only its nearest hit counts
    second.position.y = 1;
    g.add(far, near, second, box(0, 0, {}));

    const picks = pickAll(down(), g);

    expect(picks.map((p) => `${p.type}:${p.id}`)).toEqual(['item:i', 'room:r']);
    expect(picks[0].distance).toBeLessThan(picks[1].distance);
  });

  it('misses what is not under the ray', () => {
    const g = new Group();
    g.add(box(5, 5, { type: 'item', id: 'i' }));
    expect(pickAll(down(), g)).toEqual([]);
  });
});
