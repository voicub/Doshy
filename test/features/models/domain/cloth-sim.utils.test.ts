import { describe, expect, it } from 'vitest';
import {
  breathe,
  createCloth,
  displacements,
  nudge,
  setOpen,
  settle,
  stepCloth,
  wake,
  type Air,
  type ClothConfig,
  type ClothSim,
} from '@/features/models/domain/cloth-sim.utils';

const CALM: Air = { x: 0, y: 0, z: 0, flutter: 0 };
const cfg = (over: Partial<ClothConfig> = {}): ClothConfig => ({
  nx: 13,
  ny: 24,
  w: 2,
  h: 2.4,
  elev: 0,
  wallZ: -0.06,
  side: 'left',
  hangY: 2.4,
  hz: 30,
  substeps: 2,
  iterations: 2,
  lightness: 1,
  seed: 1,
  ...over,
});
const run = (sim: ClothSim, seconds: number, air: Air = CALM) => {
  for (let i = 0; i < seconds * sim.cfg.hz; i++) stepCloth(sim, air);
};
const at = (sim: ClothSim, i: number, j: number) => {
  const k = (j * sim.cfg.nx + i) * 3;
  return [sim.pos[k], sim.pos[k + 1], sim.pos[k + 2]];
};
const stretch = (sim: ClothSim) => {
  let worst = 0;
  for (let c = 0; c < sim.rest.length; c++) {
    if (sim.stiff[c] < 1) continue;
    const a = sim.ca[c] * 3;
    const b = sim.cb[c] * 3;
    const len = Math.hypot(
      sim.pos[a] - sim.pos[b],
      sim.pos[a + 1] - sim.pos[b + 1],
      sim.pos[a + 2] - sim.pos[b + 2],
    );
    worst = Math.max(worst, Math.abs(len / sim.rest[c] - 1));
  }
  return worst;
};

describe('cloth solver', () => {
  it('starts settled and asleep in its pose, and a calm hang does not move it', () => {
    const sim = createCloth(cfg());
    expect(sim.asleep).toBe(true);
    const before = sim.pos.slice();
    run(sim, 2);
    expect(Array.from(sim.pos)).toEqual(Array.from(before));
  });

  it('keeps the pinned top row where the pose puts it, whatever blows', () => {
    const sim = createCloth(cfg());
    wake(sim);
    run(sim, 3, { x: 0, y: 0, z: 2.5, flutter: 1 });
    for (let i = 0; i < sim.cfg.nx; i++) {
      const [x, y, z] = at(sim, i, 0);
      expect(x).toBeCloseTo(sim.pose[i * 3], 5);
      expect(y).toBeCloseTo(sim.cfg.h, 5);
      expect(z).toBeCloseTo(0, 5);
    }
  });

  it('keeps every stretch link near its length under a draught', () => {
    const sim = createCloth(cfg());
    wake(sim);
    run(sim, 4, { x: 0, y: 0, z: 2, flutter: 0.5 });
    expect(stretch(sim)).toBeLessThan(0.1);
  });

  it('blows toward the room: the hem swings out along +z with a draught from the window', () => {
    const sim = createCloth(cfg());
    wake(sim);
    run(sim, 3, { x: 0, y: 0, z: 2.5, flutter: 0 });
    expect(at(sim, 6, 23)[2]).toBeGreaterThan(0.05);
  });

  it('never goes through the floor or the wall', () => {
    const sim = createCloth(cfg({ elev: 0.3 }));
    wake(sim);
    run(sim, 3, { x: 0, y: 0, z: -4, flutter: 1 });
    for (let p = 0; p < sim.n; p++) {
      expect(sim.pos[p * 3 + 1]).toBeGreaterThanOrEqual(-0.3);
      expect(sim.pos[p * 3 + 2]).toBeGreaterThanOrEqual(-0.06);
    }
  });

  it('drapes over a box instead of through it', () => {
    const sim = createCloth(cfg());
    // a radiator 1.2 m wide and 0.6 m tall standing 0.1 m in front of the wall, under the cloth
    sim.colliders = [{ cx: 0, cz: 0.1, hx: 0.6, hz: 0.05, cos: 1, sin: 0, y0: 0, y1: 0.6 }];
    wake(sim);
    run(sim, 3, { x: 0, y: 0, z: 1.5, flutter: 0 });
    for (let p = 0; p < sim.n; p++) {
      const x = sim.pos[p * 3];
      const y = sim.pos[p * 3 + 1];
      const z = sim.pos[p * 3 + 2];
      const inside = Math.abs(x) < 0.59 && Math.abs(z - 0.1) < 0.04 && y > 0.01 && y < 0.59;
      expect(inside).toBe(false);
    }
  });

  it('follows the pins when the curtain opens: the cloth gathers toward its side and lags', () => {
    const sim = createCloth(cfg());
    setOpen(sim, 1);
    expect(sim.asleep).toBe(false);
    const topRight = at(sim, sim.cfg.nx - 1, 0)[0];
    expect(topRight).toBeCloseTo(-1 + 2 * (1 - 0.78), 4);
    // the free rows have not moved yet
    expect(at(sim, sim.cfg.nx - 1, 20)[0]).toBeCloseTo(1, 4);
    run(sim, 4);
    expect(Math.abs(at(sim, sim.cfg.nx - 1, 20)[0] - topRight)).toBeLessThan(0.1);
    expect(stretch(sim)).toBeLessThan(0.1);
  });

  it('a pair of panels has no link across the gap', () => {
    const sim = createCloth(cfg({ side: 'both' }));
    setOpen(sim, 1);
    run(sim, 3);
    const mid = (sim.cfg.nx - 1) / 2;
    expect(at(sim, mid + 1, 0)[0] - at(sim, mid, 0)[0]).toBeGreaterThan(1);
  });

  it('falls asleep after a second of stillness and wakes on a nudge or a breath', () => {
    const sim = createCloth(cfg());
    setOpen(sim, 1);
    run(sim, 12);
    expect(sim.asleep).toBe(true);
    nudge(sim, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 1.6);
    expect(sim.asleep).toBe(false);
    run(sim, 12);
    expect(sim.asleep).toBe(true);
    sim.clock = sim.breathAt + 0.1;
    expect(breathe(sim)).toBe(true);
    expect(sim.asleep).toBe(false);
  });

  it('is deterministic: the same inputs give the same cloth', () => {
    const make = () => {
      const s = createCloth(cfg({ seed: 3 }));
      setOpen(s, 0.6);
      run(s, 2, { x: 0.5, y: 0, z: 1.5, flutter: 1 });
      return s;
    };
    expect(Array.from(make().pos)).toEqual(Array.from(make().pos));
  });

  it('settle hangs the cloth in its pose and the displacement is zero when drawn flat', () => {
    const sim = createCloth(cfg());
    const d = new Float32Array(sim.n * 3);
    displacements(sim, d);
    expect(Math.max(...d.map(Math.abs))).toBeLessThan(1e-6);
    setOpen(sim, 1);
    settle(sim);
    expect(sim.asleep).toBe(true);
    expect(Array.from(sim.pos)).toEqual(Array.from(sim.pose));
  });

  it('a cloth with a lower rod pins every row above it', () => {
    const sim = createCloth(cfg({ hangY: 2.0 }));
    expect(sim.pinRows).toBeGreaterThan(1);
    expect(sim.invMass[sim.pinRows * sim.cfg.nx - 1]).toBe(0);
    expect(sim.invMass[sim.pinRows * sim.cfg.nx]).toBe(1);
  });
});
