import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  DOOR_BAR,
  DOOR_MAX_DEG,
  DOOR_T,
  doorBoxes,
  doorLayout,
  doorPanel,
  doorTarget,
  swingDone,
  swingStep,
  type Swing,
} from '@/features/racks/domain/rack-rig-door.utils';
import type { RackSpec } from '@/features/racks/domain/rack.model';

const cab = CATALOG['rk_cab_42u_800x1000'];
const wall =
  CATALOG['rk_wall_9u_450'] ?? Object.values(CATALOG).find((d) => d.rack?.frame === 'wall')!;
const open4 = Object.values(CATALOG).find((d) => d.rack?.frame === 'open4')!;

describe('doorLayout', () => {
  it('hinges the front door on the side the spec names, seen from the front, and swings it outward', () => {
    const left = doorLayout(
      cab,
      { ...cab.rack!, doors: { front: 'mesh', hinge: 'left' } },
      'front',
    )!;
    expect(left.hingeX).toBeLessThan(0);
    expect(left.reach).toBe(1); // the leaf reaches from the hinge toward the middle
    const right = doorLayout(
      cab,
      { ...cab.rack!, doors: { front: 'mesh', hinge: 'right' } },
      'front',
    )!;
    expect(right.hingeX).toBeGreaterThan(0);
    expect(right.reach).toBe(-1);
    expect(
      doorLayout(cab, { ...cab.rack!, doors: { front: 'mesh' } }, 'front')!.hingeX,
    ).toBeGreaterThan(0); // default right
  });

  it('turns the free edge toward the front for a front door and toward the back for a rear door', () => {
    const spec: RackSpec = { ...cab.rack!, doors: { front: 'mesh', rear: 'mesh', hinge: 'right' } };
    for (const face of ['front', 'rear'] as const) {
      const l = doorLayout(cab, spec, face)!;
      // free edge at x = reach * w from the hinge; after rotation.y = angle * turn its z is -x * sin(angle)
      const angle = Math.PI / 2;
      const z = -(l.reach * l.w) * Math.sin(angle * l.turn);
      expect(Math.sign(z)).toBe(face === 'front' ? 1 : -1);
    }
  });

  it('mirrors the rear door against the front one', () => {
    const spec: RackSpec = { ...cab.rack!, doors: { front: 'mesh', rear: 'mesh', hinge: 'left' } };
    const f = doorLayout(cab, spec, 'front')!;
    const r = doorLayout(cab, spec, 'rear')!;
    expect(Math.sign(r.hingeX)).toBe(-Math.sign(f.hingeX));
    expect(r.turn).toBe(f.turn); // mirrored hinge and mirrored face: the turn sign is the same
  });

  it('stands in front of the front rails and behind the rear rails, inside the footprint', () => {
    const spec = cab.rack!;
    const f = doorLayout(cab, spec, 'front')!;
    const r = doorLayout(cab, spec, 'rear')!;
    expect(f.z - DOOR_T / 2).toBeGreaterThan(spec.front);
    expect(r.z + DOOR_T / 2).toBeLessThan(spec.front - spec.depth);
    expect(f.z + DOOR_T / 2).toBeLessThanOrEqual(cab.d / 2 + 0.01);
    expect(r.z - DOOR_T / 2).toBeGreaterThanOrEqual(-cab.d / 2 - 0.01);
    expect(f.w).toBeLessThan(cab.w);
    expect(f.y0).toBe(spec.base);
    expect(f.h).toBeCloseTo(spec.u * 0.04445, 6);
  });

  it('has no door where the spec has none', () => {
    expect(doorLayout(open4, open4.rack!, 'front')).toBeNull();
    expect(doorLayout(wall, wall.rack!, 'rear')).toBeNull();
    expect(doorLayout(wall, wall.rack!, 'front')?.style).toBe('glass');
  });
});

describe('doorBoxes and doorPanel', () => {
  const l = { w: 0.7, h: 1.8, reach: -1 as const, face: 'front' as const };
  it('frames the leaf on the side of the hinge it reaches toward', () => {
    for (const b of doorBoxes(l)) expect(b.p[0]).toBeLessThanOrEqual(0);
    for (const b of doorBoxes({ ...l, reach: 1 })) expect(b.p[0]).toBeGreaterThanOrEqual(0);
  });
  it('keeps every bar inside the door and the panel inside the bars', () => {
    for (const b of doorBoxes(l).slice(0, 4)) {
      expect(Math.abs(b.p[0]) + b.s[0] / 2).toBeLessThanOrEqual(l.w + 1e-9);
      expect(b.p[1] - b.s[1] / 2).toBeGreaterThanOrEqual(-1e-9);
      expect(b.p[1] + b.s[1] / 2).toBeLessThanOrEqual(l.h + 1e-9);
    }
    const p = doorPanel(l);
    expect(p.s[0]).toBeCloseTo(l.w - 2 * DOOR_BAR, 9);
    expect(p.s[1]).toBeCloseTo(l.h - 2 * DOOR_BAR, 9);
  });
  it('puts the handle on the outer face of each door', () => {
    expect(doorBoxes(l)[4].p[2]).toBeGreaterThan(0);
    expect(doorBoxes({ ...l, face: 'rear' })[4].p[2]).toBeLessThan(0);
  });
});

describe('doorTarget', () => {
  it('opens fully for a sensor that says open or the view, and stays shut otherwise', () => {
    expect(doorTarget('open', false)).toBe(DOOR_MAX_DEG);
    expect(doorTarget('closed', false)).toBe(0);
    expect(doorTarget('unknown', false)).toBe(0);
    expect(doorTarget(undefined, true)).toBe(DOOR_MAX_DEG);
    expect(doorTarget(undefined, false)).toBe(0);
    expect(doorTarget('closed', true)).toBe(DOOR_MAX_DEG); // the view only previews it open
  });
});

describe('swingStep', () => {
  const run = (from: Swing, to: number, dt = 1 / 60, max = 600) => {
    let s = from;
    const path = [s.a];
    for (let i = 0; i < max && !swingDone(s, to); i++) {
      s = swingStep(s, to, dt);
      path.push(s.a);
    }
    return { s, path };
  };

  it('opens smoothly to the target without overshooting and stops exactly there', () => {
    const { s, path } = run({ a: 0, v: 0 }, 110);
    expect(s).toEqual({ a: 110, v: 0 });
    expect(Math.max(...path)).toBeLessThanOrEqual(110);
    for (let i = 1; i < path.length; i++) expect(path[i]).toBeGreaterThanOrEqual(path[i - 1]);
    expect(path.length).toBeLessThan(120); // about a second at 60 frames a second
  });

  it('starts gently and ends gently', () => {
    const { path } = run({ a: 0, v: 0 }, 110);
    const first = path[1] - path[0];
    const mid = path[Math.floor(path.length / 4)] - path[Math.floor(path.length / 4) - 1];
    const last = path[path.length - 1] - path[path.length - 2];
    expect(first).toBeLessThan(mid);
    expect(last).toBeLessThan(mid);
  });

  it('closes again the same way and takes the same time at any frame rate', () => {
    const slow = run({ a: 110, v: 0 }, 0, 1 / 30);
    const fast = run({ a: 110, v: 0 }, 0, 1 / 120, 2000);
    expect(slow.s).toEqual({ a: 0, v: 0 });
    expect(fast.s).toEqual({ a: 0, v: 0 });
    expect(slow.path.length / 30).toBeCloseTo(fast.path.length / 120, 0);
  });

  it('turns round on a new target without a jump', () => {
    let s: Swing = { a: 0, v: 0 };
    for (let i = 0; i < 20; i++) s = swingStep(s, 110, 1 / 60);
    const before = s.a;
    const next = swingStep(s, 0, 1 / 60);
    expect(Math.abs(next.a - before)).toBeLessThan(6);
  });

  it('ignores a frame that came very late and a negative step', () => {
    const late = swingStep({ a: 0, v: 0 }, 110, 5);
    const cap = swingStep({ a: 0, v: 0 }, 110, 0.05);
    expect(late).toEqual(cap);
    expect(swingStep({ a: 10, v: 0 }, 110, -1)).toEqual({ a: 10, v: 0 });
  });

  it('is done only when it sits on the target at rest', () => {
    expect(swingDone({ a: 110, v: 0 }, 110)).toBe(true);
    expect(swingDone({ a: 110, v: 1 }, 110)).toBe(false);
    expect(swingDone({ a: 109.9, v: 0 }, 110)).toBe(false);
  });
});
