import { describe, expect, it } from 'vitest';
import {
  arcMiddle,
  dragTilt,
  ringFrame,
  tiltArcAt,
  tiltRingOf,
  tiltSweep,
  type TiltRing,
} from '@/features/plan-editor/domain/tilt-gizmo.utils';

const ring: TiltRing = { x: 0, y: 0, z: 0, rot: 0, rx: 0, radius: 1 };
/** A ray from an eye at (ex, ey, ez) through the point p. */
const through = (p: [number, number, number], eye: [number, number, number] = [6, 5, 6]) => ({
  o: { x: eye[0], y: eye[1], z: eye[2] },
  d: { x: p[0] - eye[0], y: p[1] - eye[1], z: p[2] - eye[2] },
});
const DEG = Math.PI / 180;

describe('ringFrame', () => {
  it('is right handed and follows the piece: pitch about its x, roll about its z after the pitch', () => {
    for (const [rot, rx] of [
      [0, 0],
      [40, 25],
      [200, -70],
    ]) {
      for (const axis of ['pitch', 'roll'] as const) {
        const { u, v, n } = ringFrame(axis, rot, rx);
        const cross = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        cross.forEach((c, i) => expect(c).toBeCloseTo(n[i], 9));
        expect(Math.hypot(...n)).toBeCloseTo(1, 9);
      }
    }
    const pitch = ringFrame('pitch', 90, 0); // yaw 90: the piece's x points along plan +z
    expect(pitch.n[2]).toBeCloseTo(1, 9);
  });

  it('draws the arcs round the world up direction', () => {
    expect(arcMiddle(ringFrame('pitch', 0, 0))).toBeCloseTo(0, 9);
    expect(arcMiddle(ringFrame('roll', 0, 0))).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe('tiltArcAt', () => {
  it('finds the arc under the ray and none beside it', () => {
    const onPitch: [number, number, number] = [0, Math.cos(40 * DEG), Math.sin(40 * DEG)];
    expect(tiltArcAt(through(onPitch), ring, 0.1)).toBe('pitch');
    const onRoll: [number, number, number] = [Math.sin(50 * DEG), Math.cos(50 * DEG), 0];
    expect(tiltArcAt(through(onRoll), ring, 0.1)).toBe('roll');
    expect(tiltArcAt(through([0.3, 0.3, 0.3]), ring, 0.1)).toBeNull(); // inside the circle
    expect(tiltArcAt(through([0, 2, 0]), ring, 0.1)).toBeNull(); // outside it
  });

  it('does not offer the lower half, under the floor', () => {
    expect(tiltArcAt(through([0, -Math.cos(10 * DEG), Math.sin(10 * DEG)]), ring, 0.1)).toBeNull();
  });

  it('cannot read an arc seen edge on', () => {
    const alongX = { o: { x: 5, y: 1, z: 0 }, d: { x: -1, y: 0, z: 0.01 } }; // looking along the roll plane
    expect(tiltSweep(alongX, ring, 'roll')).toBeNull();
    expect(tiltSweep(alongX, ring, 'pitch')).not.toBeNull();
    expect(tiltArcAt(alongX, ring, 0.2)).not.toBe('roll');
  });
});

describe('tiltSweep and dragTilt', () => {
  it('reads the angle in the plane of the arc', () => {
    const p: [number, number, number] = [0, Math.cos(30 * DEG), Math.sin(30 * DEG)];
    expect(tiltSweep(through(p), ring, 'pitch')).toBeCloseTo(30, 6);
    const q: [number, number, number] = [Math.cos(20 * DEG), Math.sin(20 * DEG), 0];
    expect(tiltSweep(through(q), ring, 'roll')).toBeCloseTo(20, 6);
  });

  it('pitch follows the sweep, roll runs the other way, both snapped and wrapped', () => {
    expect(dragTilt('pitch', 0, 10, 40, 15)).toBe(30);
    expect(dragTilt('roll', 0, 10, 40, 15)).toBe(-30);
    expect(dragTilt('pitch', 0, 10, 32, 15)).toBe(15);
    expect(dragTilt('pitch', 0, 10, 32.37, 0)).toBe(22.37);
    expect(dragTilt('pitch', 170, 0, 30, 15)).toBe(-165); // past 180 wraps
    expect(dragTilt('pitch', 0, -170, 170, 15)).toBe(-15); // the short way round the seam
  });
});

describe('tiltRingOf', () => {
  it('pivots at the base centre on the surface it stands on', () => {
    const r = tiltRingOf(
      { x: 2, y: 3, w: 0.6, d: 0.8, h: 2, rot: 30, rx: 10, elev: 0.5 },
      2.78,
      0.2,
    );
    expect(r).toMatchObject({ x: 2, y: 3.28, z: 3, rot: 30, rx: 10 });
    expect(r.radius).toBeCloseTo(1.2, 9); // half the height, plus the gap
  });
});
