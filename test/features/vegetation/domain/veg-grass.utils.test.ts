import { describe, expect, it } from 'vitest';
import { Mesh } from '@/features/vegetation/domain/veg-builder.utils';
import { grassClump } from '@/features/vegetation/domain/veg-grass.utils';
import { rngOf, type V3 } from '@/core/utils/math-util.utils';

const CLUMP = { n: 12, h: 0.5, spread: 0.3, w: 0.04, arch: 0.6, tone: [0.2, 0.5, 0.1] as V3 };
const grow = (o: Partial<typeof CLUMP> = {}, seed = 4) => {
  const m = new Mesh();
  m.H = 1;
  m.R = 1;
  grassClump(m, rngOf(seed), { ...CLUMP, ...o });
  return m;
};

describe('grassClump', () => {
  it('draws more blades, so more triangles, for a bigger clump', () => {
    expect(grow({ n: 24 }).idx.length).toBeGreaterThan(grow({ n: 12 }).idx.length);
  });

  it('draws nothing for an empty clump', () => {
    expect(grow({ n: 0 }).idx.length).toBe(0);
  });

  it('is deterministic for a seed and differs between seeds', () => {
    expect(grow().pos).toEqual(grow().pos);
    expect(grow({}, 5).pos).not.toEqual(grow().pos);
  });

  it('keeps the blades above the ground and inside the clump height and spread', () => {
    const m = grow();
    for (let i = 0; i < m.pos.length; i += 3) {
      expect(m.pos[i + 1]).toBeGreaterThanOrEqual(-1e-9);
      expect(m.pos[i + 1]).toBeLessThanOrEqual(CLUMP.h * 1.4);
      expect(Math.hypot(m.pos[i], m.pos[i + 2])).toBeLessThanOrEqual(CLUMP.spread * 1.6);
    }
  });
});
