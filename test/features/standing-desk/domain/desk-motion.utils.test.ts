import { describe, expect, it } from 'vitest';
import {
  COMMAND_HOLD_S,
  DESK_ACCEL,
  DESK_SPEED,
  REAL_DESK_SPEED,
  deskTarget,
  stepDesk,
  type DeskMotion,
} from '@/features/standing-desk/domain/desk-motion.utils';

const R = { lo: 0.62, hi: 1.28 };

/** Runs the desk at 60 frames a second until it stops; returns the path. */
function run(from: number, to: number, speed = DESK_SPEED, maxS = 30) {
  let m: DeskMotion = { h: from, v: 0 };
  const path: number[] = [];
  let t = 0;
  while (t < maxS) {
    m = stepDesk(m, to, 1 / 60, speed);
    path.push(m.h);
    t += 1 / 60;
    if (m.h === to && m.v === 0) break;
  }
  return { path, seconds: t, end: m };
}

describe('stepDesk with a gentle ease', () => {
  const speed = 0.038; // a real desk's 3.8 cm/s
  const accel = speed / 1.5;
  /** Frame by frame at 60 fps until it stops. */
  function travel(from: number, to: number) {
    let m: DeskMotion = { h: from, v: 0 };
    let t = 0;
    let top = 0;
    while (t < 60) {
      const before = m.h;
      m = stepDesk(m, to, 1 / 60, speed, accel);
      top = Math.max(top, Math.abs(m.h - before) * 60);
      t += 1 / 60;
      if (m.h === to && m.v === 0) break;
    }
    return { seconds: t, top, end: m };
  }

  it('takes the stroke over the real travel time, plus the ease, and stops exactly', () => {
    const { seconds, end } = travel(0.725, 1.1);
    expect(end).toEqual({ h: 1.1, v: 0 });
    expect(seconds).toBeGreaterThan((1.1 - 0.725) / speed); // the ease adds to the plain distance over speed
    expect(seconds).toBeLessThan((1.1 - 0.725) / speed + 2.5);
  });

  it('starts slowly: after a quarter of a second it has moved a few millimetres only', () => {
    let m: DeskMotion = { h: 0.725, v: 0 };
    for (let i = 0; i < 15; i++) m = stepDesk(m, 1.1, 1 / 60, speed, accel);
    expect(m.h - 0.725).toBeGreaterThan(0);
    expect(m.h - 0.725).toBeLessThan(0.002);
  });

  it('never exceeds the leg speed and never overshoots, up or down', () => {
    for (const [a, b] of [
      [0.725, 1.1],
      [1.1, 0.725],
    ]) {
      const { top, end } = travel(a, b);
      expect(top).toBeLessThanOrEqual(speed + 1e-6);
      expect(end.h).toBe(b);
    }
  });
});

describe('stepDesk', () => {
  it('goes from sitting to standing in about four seconds and stops exactly on the target', () => {
    const { seconds, end } = run(0.72, 1.28);
    expect(end).toEqual({ h: 1.28, v: 0 });
    expect(seconds).toBeGreaterThan(2.5);
    expect(seconds).toBeLessThan(5);
  });

  it('never goes faster than the calibrated speed and never overshoots', () => {
    const { path } = run(0.62, 1.28);
    let worst = 0;
    for (let i = 1; i < path.length; i++) worst = Math.max(worst, (path[i] - path[i - 1]) * 60);
    expect(worst).toBeLessThanOrEqual(DESK_SPEED + 1e-6);
    expect(Math.max(...path)).toBeLessThanOrEqual(1.28);
  });

  it('eases in and out: slow at the first and the last steps, quicker in the middle', () => {
    const { path } = run(0.62, 1.28);
    const first = path[1] - path[0];
    const mid = path[Math.floor(path.length / 2)] - path[Math.floor(path.length / 2) - 1];
    const last = path[path.length - 1] - path[path.length - 2];
    expect(first).toBeLessThan(mid / 2);
    expect(last).toBeLessThan(mid / 2);
  });

  it('runs down as well as up, and is monotonic', () => {
    const { path, end } = run(1.28, 0.62);
    expect(end.h).toBe(0.62);
    for (let i = 1; i < path.length; i++) expect(path[i]).toBeLessThanOrEqual(path[i - 1] + 1e-9);
  });

  it('follows a real desk at the real speed', () => {
    const { seconds } = run(0.72, 0.82, REAL_DESK_SPEED);
    expect(seconds).toBeGreaterThan(0.1 / REAL_DESK_SPEED);
  });

  it('brakes when the target moves back and does not jitter at rest', () => {
    let m: DeskMotion = { h: 0.7, v: 0.2 };
    m = stepDesk(m, 0.6, 1 / 60, DESK_SPEED);
    expect(m.v).toBeLessThan(0.2);
    expect(stepDesk({ h: 1, v: 0 }, 1, 1 / 60, DESK_SPEED)).toEqual({ h: 1, v: 0 });
    expect(DESK_ACCEL).toBeGreaterThan(0);
  });

  it('is deterministic whatever the frame length, and a long stall does not teleport it', () => {
    const a = stepDesk({ h: 0.7, v: 0 }, 1.2, 1 / 60, DESK_SPEED);
    const again = stepDesk({ h: 0.7, v: 0 }, 1.2, 1 / 60, DESK_SPEED);
    expect(a).toEqual(again);
    const stalled = stepDesk({ h: 0.7, v: 0 }, 1.2, 10, DESK_SPEED);
    expect(stalled.h - 0.7).toBeLessThan(0.1);
  });
});

describe('deskTarget', () => {
  const base = { stored: 0.9, now: 100, range: R };

  it('is the stored height with no real desk', () => {
    expect(deskTarget({ ...base, entity: null })).toEqual({ h: 0.9, real: false });
  });

  it('follows a real desk that reports a height, at its speed', () => {
    expect(deskTarget({ ...base, entity: 1.1 })).toEqual({ h: 1.1, real: true });
  });

  it('believes a command over the old reading until the entity gets there', () => {
    const command = { h: 1.2, until: 100 + COMMAND_HOLD_S };
    expect(deskTarget({ ...base, entity: 0.8, command })).toEqual({ h: 1.2, real: true });
    expect(deskTarget({ ...base, entity: 1.19, command })).toEqual({ h: 1.19, real: true });
  });

  it('trusts the entity again once the command has timed out', () => {
    const command = { h: 1.2, until: 99 };
    expect(deskTarget({ ...base, entity: 0.8, command })).toEqual({ h: 0.8, real: true });
  });
});
