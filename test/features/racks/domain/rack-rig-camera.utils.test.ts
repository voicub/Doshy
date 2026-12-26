import { describe, expect, it } from 'vitest';
import {
  FILL_H,
  PINNED_RACK_MAX_ZOOM,
  faceAzimuth,
  rackFraming,
} from '@/features/racks/domain/rack-rig-camera.utils';
import { viewAxes } from '@/features/plans/domain/room-isolate.utils';

const box = { x: 4, y: 2, rot: 0, w: 0.8, d: 1, h: 2.1 };
const free = { left: 0, right: 0, top: 0, bottom: 0 };
const o = {
  azimuth: 0,
  elevation: 35.264,
  width: 1000,
  height: 600,
  inset: free,
  minZoom: 10,
  maxZoom: 220,
};

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('faceAzimuth', () => {
  it('looks from where the rack faces: its +z turned by the item rotation (the group turns by -rot)', () => {
    expect(faceAzimuth(0, 'front')).toBe(0);
    expect(faceAzimuth(90, 'front')).toBe(270);
    expect(faceAzimuth(180, 'front')).toBe(180);
    expect(faceAzimuth(0, 'rear')).toBe(180);
    expect(faceAzimuth(90, 'rear')).toBe(90);
    expect(faceAzimuth(-45, 'front')).toBe(45);
  });

  it('agrees with the scene: the camera at that azimuth sits on the side the rack front points to', () => {
    for (const rot of [0, 30, 90, 200]) {
      const az = (faceAzimuth(rot, 'front') * Math.PI) / 180;
      const camera = [Math.sin(az), 0, Math.cos(az)];
      const theta = (-rot * Math.PI) / 180; // the item group's rotation.y
      const front = [Math.sin(theta), 0, Math.cos(theta)]; // local +z after the turn
      expect(dot(camera, front)).toBeCloseTo(1, 9);
    }
  });
});

describe('rackFraming', () => {
  it('fills about 70 percent of the free height with the rack', () => {
    const f = rackFraming(box, o);
    const e = (35.264 * Math.PI) / 180;
    const screenH = box.h * Math.cos(e) + box.d * Math.sin(e); // the rack's height on screen (m)
    expect((screenH * f.zoom) / o.height).toBeCloseTo(FILL_H, 2);
  });

  it('centres on the rack when nothing covers the screen', () => {
    const f = rackFraming(box, o);
    expect(f.target[0]).toBeCloseTo(4, 6);
    expect(f.target[1]).toBeCloseTo(0.5 * 2.1, 6);
    expect(f.target[2]).toBeCloseTo(2, 6);
  });

  it('shrinks to the free area and moves the target so the rack sits beside a panel', () => {
    const wide = rackFraming(box, o);
    const covered = rackFraming(box, { ...o, inset: { left: 0, right: 400, top: 0, bottom: 0 } });
    expect(covered.zoom).toBeLessThanOrEqual(wide.zoom);
    // the free area is the left 600 px: its centre is 200 px left of the screen's, so the target moves 200 px along +u (screen right)
    const { right } = viewAxes(0, 35.264);
    const shift = [0, 1, 2].map((i) => covered.target[i] - wide.target[i]);
    expect(dot(shift, right)).toBeCloseTo(200 / covered.zoom, 6);
  });

  it('is limited by the width of a narrow free area', () => {
    const narrow = rackFraming(box, { ...o, width: 120, inset: free });
    expect(narrow.zoom * box.w).toBeLessThanOrEqual(120 * 0.9 + 1e-6);
    expect(narrow.zoom).toBeLessThan(rackFraming(box, o).zoom);
  });

  it('keeps the zoom inside the scene limits', () => {
    expect(rackFraming(box, { ...o, height: 20000, width: 20000 }).zoom).toBe(220);
    expect(rackFraming(box, { ...o, height: 20, width: 20 }).zoom).toBe(10);
  });

  it('lets a small wall rack fill an embedded card when the zoom ceiling is the pinned one', () => {
    const wall = { x: 1, y: 1, rot: 0, w: 0.6, d: 0.45, h: 0.35 };
    const scene = rackFraming(wall, { ...o, width: 1366, height: 768 });
    const pinned = rackFraming(wall, {
      ...o,
      width: 1366,
      height: 768,
      maxZoom: PINNED_RACK_MAX_ZOOM,
    });
    expect(scene.zoom).toBe(220);
    expect(pinned.zoom).toBeGreaterThan(800);
    expect(pinned.zoom).toBeLessThanOrEqual(PINNED_RACK_MAX_ZOOM);
  });

  it('frames a turned rack by its real outline, not its bounding box', () => {
    const rot = 90;
    const az = faceAzimuth(rot, 'front');
    const turned = rackFraming({ ...box, rot }, { ...o, azimuth: az });
    const straight = rackFraming(box, o);
    expect(turned.zoom).toBeCloseTo(straight.zoom, 6); // same view of the same rack
    expect(turned.target[0]).toBeCloseTo(4, 6);
    expect(turned.target[2]).toBeCloseTo(2, 6);
  });

  it('adds the rack elevation (a rack on a raised floor or a bracket)', () => {
    const raised = rackFraming({ ...box, elev: 1 }, o);
    expect(raised.target[1]).toBeCloseTo(1 + 0.5 * 2.1, 6);
  });
});
