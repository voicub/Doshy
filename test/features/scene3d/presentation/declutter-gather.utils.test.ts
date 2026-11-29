import { afterEach, describe, expect, it } from 'vitest';
import { Object3D, OrthographicCamera } from 'three';
import { OPEN_PRIORITY, STEM } from '@/features/scene3d/domain/declutter-marker.constants';
import type { Anchor } from '@/features/scene3d/domain/declutter.utils';
import type { Slab } from '@/features/scene3d/domain/occlusion.utils';
import { gatherAnchors, trackSight } from '@/features/scene3d/presentation/declutter-gather.utils';
import {
  entries,
  ui,
  type Entry,
} from '@/features/scene3d/presentation/declutter-markers.registry';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import {
  anchorAt,
  makeDeclutterEntry,
} from '@test/features/scene3d/presentation/declutter-entry.fixture';

const W = 800;
const H = 600;

/** An orthographic camera on +z looking at the origin: 20 m across the screen, so 1 m is 40 px wide. */
const camera = () => {
  const cam = new OrthographicCamera(-10, 10, 7.5, -7.5, 0.1, 100);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
};

const sight = () => ({ v: 0, tx: 0, ty: 0, tz: 0, slabs: null as Slab[] | null });

const gather = (over: Partial<Parameters<typeof gatherAnchors>[0]> = {}) => {
  const cam = camera();
  const ov = sight();
  const slabs: Slab[] = [];
  trackSight(ov, cam, slabs);
  const items: Entry[] = [];
  const anch: Anchor[] = [];
  const g = {
    cam,
    W,
    H,
    plan: makePlan(),
    focusRoom: null,
    declutter: true,
    zoomedIn: false,
    minPx: 0,
    dotPx: 18,
    zone: undefined,
    ov,
    slabs,
    items,
    anch,
    ...over,
  };
  return { g, items, anch, ov, cam };
};

const add = (
  id: string,
  x: number,
  y: number,
  z: number,
  overrides: Partial<Entry> = {},
  parent?: Object3D,
) => {
  const fake = makeDeclutterEntry(id, { obj: anchorAt(x, y, z, parent), ...overrides });
  entries.add(fake.entry);
  return fake.entry;
};

afterEach(() => {
  entries.clear();
  ui.open = ui.expanded = null;
});

describe('trackSight', () => {
  it('points the sight line at the camera and counts a new version when the camera turns', () => {
    const cam = camera();
    const ov = sight();
    trackSight(ov, cam, []);
    expect([ov.tx, ov.ty, ov.tz]).toEqual([0, 0, 1]);
    expect(ov.v).toBe(1);
    trackSight(ov, cam, ov.slabs as Slab[]);
    expect(ov.v).toBe(1); // nothing changed: the cached answers stay good
    cam.position.set(10, 0, 0);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    trackSight(ov, cam, ov.slabs as Slab[]);
    expect(ov.v).toBe(2);
    expect(ov.tx).toBeCloseTo(1, 6);
  });

  it('counts a new version when the walls to test against change', () => {
    const cam = camera();
    const ov = sight();
    trackSight(ov, cam, []);
    trackSight(ov, cam, []); // another array of walls
    expect(ov.v).toBe(2);
  });
});

describe('gatherAnchors', () => {
  it('projects a label to screen pixels and lifts a badge above its device by the stem', () => {
    const e = add('a', 2, 0, 0);
    const { g, items, anch } = gather();
    expect(gatherAnchors(g)).toBe(true);
    expect(items).toEqual([e]);
    expect(anch[0]).toMatchObject({
      id: 'a',
      ax: 480,
      ay: 300,
      x: 480,
      y: 300 - STEM - 12,
      w: 72,
      h: 24,
    });
  });

  it('centres a ring or link on its device with no stem', () => {
    add('r', 0, 0, 0, { kind: 'ring' });
    const { g, anch } = gather();
    gatherAnchors(g);
    expect(anch[0].y).toBe(anch[0].ay);
  });

  it('reports no change when nothing moved, so an idle scene costs the projection only', () => {
    add('a', 2, 0, 0);
    const first = gather();
    expect(gatherAnchors(first.g)).toBe(true);
    const second = gather();
    expect(gatherAnchors({ ...second.g, items: [], anch: [] })).toBe(false);
  });

  it('drops a label that is off screen and flags the change once', () => {
    const e = add('far', 100, 0, 0);
    const { g, items } = gather();
    expect(gatherAnchors(g)).toBe(false);
    expect(items).toHaveLength(0);
    expect(e.inView).toBe(false);
    e.inView = true; // it was in view last frame
    expect(gatherAnchors(gather().g)).toBe(true);
  });

  it('drops a label behind the camera', () => {
    add('behind', 0, 0, 50);
    const { g, items } = gather();
    gatherAnchors(g);
    expect(items).toHaveLength(0);
  });

  it('drops a label whose storey is hidden', () => {
    const storey = new Object3D();
    storey.visible = false;
    add('up', 0, 0, 0, {}, storey);
    const { g, items } = gather();
    gatherAnchors(g);
    expect(items).toHaveLength(0);
  });

  it('hides a label behind a wall as seen from the camera, except an alert or a chip', () => {
    const wall: Slab = { x: -5, z: 5, ux: 1, uz: 0, len: 10, r: 0.06, y0: 0, y1: 3 };
    add('plain', 0, 1, 0);
    add('alert', 1, 1, 0, { alert: true });
    add('chip', 2, 1, 0, { kind: 'chip' });
    const cam = camera();
    const ov = sight();
    const slabs = [wall];
    trackSight(ov, cam, slabs);
    const items: Entry[] = [];
    gatherAnchors({
      cam,
      W,
      H,
      plan: makePlan(),
      focusRoom: null,
      declutter: true,
      zoomedIn: false,
      minPx: 0,
      dotPx: 18,
      zone: undefined,
      ov,
      slabs,
      items,
      anch: [],
    });
    expect(items.map((e) => e.id)).toEqual(['alert', 'chip']);
  });

  it('shows labels behind walls when Declutter is off', () => {
    const wall: Slab = { x: -5, z: 5, ux: 1, uz: 0, len: 10, r: 0.06, y0: 0, y1: 3 };
    add('plain', 0, 1, 0);
    const cam = camera();
    const ov = sight();
    trackSight(ov, cam, [wall]);
    const items: Entry[] = [];
    gatherAnchors({
      cam,
      W,
      H,
      plan: makePlan(),
      focusRoom: null,
      declutter: false,
      zoomedIn: false,
      minPx: 0,
      dotPx: 18,
      zone: undefined,
      ov,
      slabs: [wall],
      items,
      anch: [],
    });
    expect(items).toHaveLength(1);
  });

  it('shrinks a calm sensor to a dot with the full size kept for fanning out', () => {
    add('s', 0, 0, 0, { dotColor: '#8a98a3' });
    const { g, anch } = gather();
    gatherAnchors(g);
    expect(anch[0]).toMatchObject({ w: 18, h: 18, fw: 72, fh: 24 });
    expect(anch[0].y).toBe(anch[0].ay);
  });

  it('keeps a calm sensor in full when zoomed in, opened or in the focused room, and an alert always', () => {
    add('s', 0, 0, 0, { dotColor: '#8a98a3' });
    gatherAnchors(gather({ zoomedIn: true }).g);
    const zoomed = [...entries][0];
    expect(zoomed.cDot).toBe(false);
    ui.open = 's';
    const opened = gather();
    gatherAnchors(opened.g);
    expect(opened.anch[0].priority).toBe(OPEN_PRIORITY);
    expect([...entries][0].cOpen).toBe(true);
  });

  it('keeps a sensor of the focused room in full', () => {
    const e = add('s', 0, 0, 0, { dotColor: '#8a98a3', group: 'kitchen' });
    gatherAnchors(gather({ focusRoom: 'kitchen' }).g);
    expect(e.cDot).toBe(false);
    gatherAnchors(gather({ focusRoom: 'hall' }).g);
    expect(e.cDot).toBe(true);
  });

  it('never shrinks an alert to a dot', () => {
    const e = add('leak', 0, 0, 0, { dotColor: '#f00', alert: true });
    gatherAnchors(gather().g);
    expect(e.cDot).toBe(false);
  });

  it('grows a label to the touch target size on a coarse pointer', () => {
    add('a', 0, 0, 0);
    const { g, anch } = gather({ minPx: 44, dotPx: 44 });
    gatherAnchors(g);
    expect(anch[0].h).toBe(44);
    expect(anch[0].w).toBe(72);
  });

  it('skips a marker whose 3D anchor is not mounted yet', () => {
    add('a', 0, 0, 0, { obj: null });
    const { g, items } = gather();
    expect(gatherAnchors(g)).toBe(false);
    expect(items).toHaveLength(0);
  });
});
