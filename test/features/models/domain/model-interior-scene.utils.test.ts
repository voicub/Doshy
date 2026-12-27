import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import {
  interiorReport,
  scanScene,
  stripInterior,
} from '@/features/models/domain/model-interior-scene.utils';
import { carcass, cabinet, drawer, handle, names, screw, shelf } from './interior-cabinet.fixture';

const immediate = () => Promise.resolve();

describe('stripInterior', () => {
  it('removes the drawer, the screw and the shelf inside a closed carcass and keeps the shell and the handle outside', async () => {
    const root = cabinet([...carcass(), ...drawer(), screw(), shelf(), handle()]);

    const out = await stripInterior(root, { tick: immediate });

    expect(names(out.root).sort()).toEqual([...names(cabinet(carcass())), 'handle'].sort());
    expect(out.removed).toBeGreaterThan(0);
    expect(out.removed).toBeLessThan(out.total);
  });

  it('keeps the whole interior of a cabinet whose front is open', async () => {
    const root = cabinet([...carcass(false), ...drawer(), screw(), shelf(), handle()]);

    const out = await stripInterior(root, { tick: immediate });

    expect(out.removed).toBe(0);
    expect(out.root).toBe(root);
  });

  it('keeps what stands behind a glass door', async () => {
    const glass = carcass().map((m) =>
      m.name === 'shell-front'
        ? Object.assign(m, {
            material: new MeshStandardMaterial({ transparent: true, opacity: 0.3 }),
          })
        : m,
    );
    const root = cabinet([...glass, ...drawer(), screw(), shelf()]);

    const out = await stripInterior(root, { tick: immediate });

    expect(names(out.root)).toEqual(expect.arrayContaining(['drawer-front', 'screw', 'shelf']));
  });

  it('keeps a part that sticks out of a wall only a little', async () => {
    const pin = new Mesh(new BoxGeometry(0.02, 0.02, 0.2), new MeshStandardMaterial());
    pin.name = 'pin';
    pin.position.set(0, 0.2, 0.5 / 2 - 0.1 + 0.02);
    const root = cabinet([...carcass(), pin]);

    const out = await stripInterior(root, { tick: immediate });

    expect(names(out.root)).toContain('pin');
  });

  it('follows the transforms of the nodes: a rotated and moved cabinet gives the same answer', async () => {
    const inner = cabinet([...carcass(), ...drawer(), screw(), shelf(), handle()]);
    const outer = new Group();
    outer.add(inner);
    inner.position.set(3, 1, -2);
    inner.rotation.set(0.4, 1.1, -0.3);
    inner.scale.set(2, 1.5, 1);

    const out = await stripInterior(outer, { tick: immediate });

    expect(names(out.root).sort()).toEqual([...names(cabinet(carcass())), 'handle'].sort());
  });

  it('reports the same numbers as a preview and leaves the scene alone', async () => {
    const root = cabinet([...carcass(), ...drawer(), screw(), shelf(), handle()]);
    const before = scanScene(root).soup.index.length / 3;

    const report = await interiorReport(root, { tick: immediate });

    expect(report.total).toBe(before);
    expect(report.removed).toBeGreaterThan(0);
    expect(root.children).toHaveLength(carcass().length + drawer().length + 3);
  });
});
