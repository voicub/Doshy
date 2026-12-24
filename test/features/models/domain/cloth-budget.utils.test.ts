import { describe, expect, it } from 'vitest';
import { TIERS, TIER_ORDER } from '@/core/lib/quality.store';
import {
  chooseAwake,
  clothConfig,
  lightnessOf,
  seedOf,
  worthSimulating,
} from '@/features/models/domain/cloth-budget.utils';
import { askAwake, dropAwake, nudgeCloth, onNudge } from '@/features/models/domain/cloth.runtime';

describe('cloth budget by tier', () => {
  it('Eco and Light never simulate, Balanced 2, Detailed 4, Ultra 8, and the grid grows with the tier', () => {
    expect(TIER_ORDER.map((t) => TIERS[t].cloth.awake)).toEqual([0, 0, 2, 4, 8]);
    expect(TIERS.medium.cloth).toMatchObject({ nx: 13, ny: 24, substeps: 2, hz: 30 });
    for (const t of TIER_ORDER) expect(TIERS[t].cloth.nx % 2).toBe(1);
    const cells = TIER_ORDER.map((t) => TIERS[t].cloth.nx * TIERS[t].cloth.ny);
    expect(cells).toEqual([...cells].sort((a, b) => a - b));
  });

  it('picks the nearest few that want to run, the same way every time', () => {
    const wants = [
      { id: 'c', dist: 4 },
      { id: 'a', dist: 2 },
      { id: 'b', dist: 2 },
      { id: 'd', dist: 9 },
    ];
    expect([...chooseAwake(wants, 2)]).toEqual(['a', 'b']);
    expect([...chooseAwake([...wants].reverse(), 2)]).toEqual(['a', 'b']);
    expect(chooseAwake(wants, 0).size).toBe(0);
    expect(chooseAwake(wants, 8).size).toBe(4);
  });

  it('only a curtain on screen, within 12 m and 80 px tall is worth a step', () => {
    expect(worthSimulating({ onScreen: true, dist: 5, px: 150 })).toBe(true);
    expect(worthSimulating({ onScreen: false, dist: 5, px: 150 })).toBe(false);
    expect(worthSimulating({ onScreen: true, dist: 13, px: 150 })).toBe(false);
    expect(worthSimulating({ onScreen: true, dist: 5, px: 40 })).toBe(false);
  });

  it('a heavy cloth is moved less by the air than a net', () => {
    expect(lightnessOf('sheer')).toBeGreaterThan(lightnessOf('plain'));
    expect(lightnessOf('plain')).toBeGreaterThan(lightnessOf('blackout'));
    expect(seedOf('it_1')).toBe(seedOf('it_1'));
    expect(seedOf('it_1')).not.toBe(seedOf('it_2'));
  });

  it('builds the solver settings from the tier and the piece', () => {
    const cfg = clothConfig(
      TIERS.high.cloth,
      { w: 2.2, h: 2.4, d: 0.12, elev: 0 },
      { side: 'both', hang: 2.2, role: 'blackout', id: 'x' },
    );
    expect(cfg).toMatchObject({
      nx: 15,
      ny: 28,
      w: 2.2,
      h: 2.4,
      wallZ: -0.06,
      hangY: 2.2,
      side: 'both',
      lightness: 0.4,
    });
    expect(
      clothConfig(
        TIERS.high.cloth,
        { w: 2, h: 2.4, d: 0.1, elev: 0 },
        { side: 'left', hang: undefined, role: 'sheer', id: 'x' },
      ).hangY,
    ).toBe(2.4);
    expect(
      clothConfig(
        TIERS.high.cloth,
        { w: 2, h: 2.4, d: 0.1, elev: 0 },
        { side: 'left', hang: 9, role: 'sheer', id: 'x' },
      ).hangY,
    ).toBe(2.4);
  });
});

describe('cloth runtime', () => {
  it('gives the places to the nearest curtains, one frame late, and frees a curtain that leaves', () => {
    expect(askAwake('a', 1, 1, 1)).toBe(false);
    askAwake('b', 5, 1, 1);
    expect(askAwake('a', 1, 2, 1)).toBe(true);
    expect(askAwake('b', 5, 2, 1)).toBe(false);
    dropAwake('a');
    expect(askAwake('b', 5, 3, 1)).toBe(true); // a left before the frame, so b has the place
    dropAwake('b');
  });

  it('delivers a tap to the curtain that listens, and not after it stops', () => {
    const seen: number[] = [];
    const stop = onNudge('n1', (p) => seen.push(p.x));
    nudgeCloth('n1', { x: 3, y: 0, z: 0 });
    nudgeCloth('other', { x: 9, y: 0, z: 0 });
    stop();
    nudgeCloth('n1', { x: 4, y: 0, z: 0 });
    expect(seen).toEqual([3]);
  });
});
