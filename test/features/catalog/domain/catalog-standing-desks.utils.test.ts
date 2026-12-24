import { describe, expect, it } from 'vitest';
import { searchKinds } from '@/features/catalog/domain/catalog-search.utils';
import { legTubes, TOP_T } from '@/features/catalog/domain/catalog-standing-desks-kit.utils';
import { STANDING_DESKS } from '@/features/catalog/domain/catalog-standing-desks.utils';
import { CATALOG, KINDS } from '@/features/catalog/domain/catalog.utils';
import { surfaceTop } from '@/features/plan-editor/domain/perch.utils';

const ids = Object.keys(STANDING_DESKS);
const MIN_OVERLAP = 0.03; // a sliding tube keeps at least this much inside the tube it slides out of

describe('the standing desk kinds', () => {
  it('are in the catalog, in Office, with fresh ids that start with sd_', () => {
    expect(ids.length).toBeGreaterThanOrEqual(12);
    for (const id of ids) {
      expect(id).toMatch(/^sd_[a-z0-9_]+$/);
      expect(CATALOG[id]).toBe(STANDING_DESKS[id]);
      expect(CATALOG[id].cat).toBe('Office');
    }
    expect(new Set(KINDS).size).toBe(KINDS.length);
  });

  it('are height adjustable: a range inside 0.55 to 1.3 m, as tall as the highest pose, a keypad inside the footprint', () => {
    for (const id of ids) {
      const d = CATALOG[id];
      expect(d.lift, id).toBeDefined();
      const { lo, hi, pad } = d.lift!;
      expect(lo).toBeGreaterThanOrEqual(0.55);
      expect(hi).toBeLessThanOrEqual(1.3);
      expect(hi - lo).toBeGreaterThan(0.45);
      expect(d.h).toBe(hi);
      expect(Math.abs(pad[0])).toBeLessThanOrEqual(d.w / 2);
      expect(Math.abs(pad[2])).toBeLessThanOrEqual(d.d / 2 + 0.001);
    }
  });

  it('draw the desktop at the lowest height, and it is the surface things stand on', () => {
    for (const id of ids) {
      const d = CATALOG[id];
      expect(surfaceTop(d), id).toBeCloseTo(d.lift!.lo, 6);
      const tops = d.parts.filter((p) => p.rise === 1 && p.s[1] === TOP_T);
      expect(tops.length, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('keep every part inside the footprint and inside the lowest pose', () => {
    for (const id of ids) {
      const d = CATALOG[id];
      for (const p of d.parts) {
        const [x, y, z] = p.p;
        expect(Math.abs(x) + p.s[0] / 2, `${id} x`).toBeLessThanOrEqual(d.w / 2 + 0.01);
        expect(z - p.s[2] / 2, `${id} back`).toBeGreaterThanOrEqual(-d.d / 2 - 0.01);
        expect(z + p.s[2] / 2, `${id} front`).toBeLessThanOrEqual(d.d / 2 + 0.01);
        expect(y - p.s[1] / 2, `${id} y`).toBeGreaterThanOrEqual(-0.001);
        expect(y + p.s[1] / 2, `${id} top`).toBeLessThanOrEqual(d.lift!.lo + 0.003);
      }
    }
  });

  it('give every part a rise between 0 and 1, with telescoping tubes that rise by stages', () => {
    for (const id of ids) {
      const d = CATALOG[id];
      expect(d.parts.every((p) => p.rise === undefined || (p.rise > 0 && p.rise <= 1))).toBe(true);
      const rises = new Set(d.parts.filter((p) => p.rise && p.rise < 1).map((p) => p.rise));
      expect(rises.size <= 1, id).toBe(true); // a three stage leg has a middle tube at 0.5, a two stage leg none
    }
  });

  it('never let a sliding tube leave the tube below it or sink into the floor at any height', () => {
    for (const id of ids) {
      const { lo, hi } = CATALOG[id].lift!;
      const stages = CATALOG[id].parts.some((p) => p.rise === 0.5) ? 3 : 2;
      const tubes = legTubes({ lo, hi, stages });
      let belowTop = lo - TOP_T - 0.015; // the outer tube's top
      let belowRise = 0;
      for (const t of tubes) {
        expect(t.bottom, `${id} sits above the floor`).toBeGreaterThanOrEqual(0);
        const overlap = belowTop + belowRise * (hi - lo) - (t.bottom + t.rise * (hi - lo));
        expect(overlap, `${id} tube ${t.rise}`).toBeGreaterThanOrEqual(MIN_OVERLAP);
        belowTop = t.top;
        belowRise = t.rise;
      }
    }
  });

  it('are found by the words people search for', () => {
    for (const q of [
      'standing desk',
      'sit-stand',
      'height adjustable',
      'electric desk',
      'bekant',
      'idasen',
      'uppspel',
    ]) {
      const hit = searchKinds(CATALOG, KINDS, q).filter((k) => k.startsWith('sd_'));
      expect(hit.length, q).toBeGreaterThan(0);
    }
  });

  it('name IKEA designs by the maker and the rest Generic', () => {
    expect(CATALOG.sd_bekant_160x80.brand).toBe('IKEA');
    expect(CATALOG.sd_gen_160x80.brand).toBe('Generic');
  });

  it('come as one motor and two motor frames, rectangular and L shaped in both hands', () => {
    const motors = (id: string) =>
      CATALOG[id].parts.filter((p) => p.rise === 1 && p.s[0] === 0.24 && p.s[1] === 0.07).length;
    expect(motors('sd_gen_120x60')).toBe(1);
    expect(motors('sd_gen_160x80')).toBe(0);
    const l = ids.filter((id) => id.includes('_l_'));
    expect(l.some((id) => id.endsWith('right'))).toBe(true);
    expect(l.some((id) => id.endsWith('left'))).toBe(true);
    for (const id of l) expect(CATALOG[id].d).toBeGreaterThan(1);
  });

  it('rests a worktop on two ALEX drawer units: the top is level with them lowest and the legs stand clear of them', () => {
    const top = CATALOG.sd_worktop_alex_180x70;
    const alex = CATALOG.of_alex_drawers;
    expect(top.lift!.lo - TOP_T).toBeCloseTo(alex.h, 6); // underside of the top on the drawers' top plates
    const inner = top.w / 2 - alex.w; // the drawers stand flush with the ends: their inner edges
    const legs = top.parts.filter((p) => p.rise === undefined && p.s[1] > 0.1 && p.s[0] <= 0.07);
    expect(legs.length).toBeGreaterThanOrEqual(2);
    for (const l of legs)
      expect(Math.abs(l.p[0]) + l.s[0] / 2, 'leg clear of a drawer unit').toBeLessThanOrEqual(
        inner,
      );
    expect(top.lift!.hi - top.lift!.lo).toBeGreaterThan(0.45);
    expect(searchKinds(CATALOG, KINDS, 'kitchen table top')).toContain('sd_worktop_alex_180x70');
  });
});
