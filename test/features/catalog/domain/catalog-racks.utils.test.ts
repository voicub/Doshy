import { describe, expect, it } from 'vitest';
import { RACKS } from '@/features/catalog/domain/catalog-racks.utils';
import { RACK_GEAR } from '@/features/catalog/domain/catalog-rack-gear.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { MINI_RAIL_M, RAIL_OPENING_M, U_M } from '@/features/racks/domain/rack.model';

const entries = Object.entries(RACKS);
const TOL = 0.005;

describe('the rack kinds', () => {
  it('offers a sane number of racks, all in the catalog under rk_ ids', () => {
    expect(entries.length).toBeGreaterThanOrEqual(20);
    expect(entries.length).toBeLessThanOrEqual(26);
    for (const [id] of entries) {
      expect(id.startsWith('rk_')).toBe(true);
      expect(CATALOG[id]).toBe(RACKS[id]);
    }
  });

  it('labels, tags and brands every rack in plain words without dashes', () => {
    for (const [id, d] of entries) {
      expect(d.label, id).toBeTruthy();
      expect(d.tags, id).toContain('rack');
      expect(d.brand).toBe('Generic');
      expect(d.cat).toBe('Rack');
      expect(`${d.label} ${d.tags}`, id).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('is solid, never perches and carries a rack spec', () => {
    for (const [id, d] of entries) {
      expect(d.solid, id).toBe(true);
      expect(d.perch, id).toBeUndefined();
      expect(d.rack, id).toBeDefined();
      expect(d.gear, id).toBeUndefined();
    }
  });

  it('is as tall as base + u * U + top', () => {
    for (const [id, d] of entries) {
      const r = d.rack!;
      expect(Math.abs(d.h - (r.base + r.u * U_M + r.top)), id).toBeLessThan(0.001);
    }
  });

  it('keeps every part inside the footprint box', () => {
    for (const [id, d] of entries)
      for (const p of d.parts) {
        const [x, y, z] = p.p;
        const [sx, sy, sz] = p.s;
        expect(Math.abs(x) + sx / 2, id).toBeLessThanOrEqual(d.w / 2 + TOL);
        expect(Math.abs(z) + sz / 2, id).toBeLessThanOrEqual(d.d / 2 + TOL);
        expect(y - sy / 2, id).toBeGreaterThanOrEqual(-TOL);
        expect(y + sy / 2, id).toBeLessThanOrEqual(d.h + TOL);
      }
  });

  it('puts the rails of a 19 inch rack at +-0.2413 and of a 10 inch rack at +-0.127', () => {
    for (const [id, d] of entries) {
      const r = d.rack!;
      const rx = r.width === '10' ? MINI_RAIL_M / 2 : RAIL_OPENING_M / 2;
      const rails = d.parts.filter((p) => p.s[0] === 0.02 && Math.abs(p.s[1] - r.u * U_M) < 1e-6);
      expect(rails.length, id).toBe(r.frame === 'open2' ? 2 : 4);
      for (const p of rails) expect(Math.abs(Math.abs(p.p[0]) - rx), id).toBeLessThan(0.001);
      // the rail's front face sits right behind where a faceplate ends
      const front = Math.max(...rails.map((p) => p.p[2] + p.s[2] / 2));
      expect(front, id).toBeCloseTo(r.front - 0.003, 4);
    }
  });

  it('leaves a clear 19 inch opening between the corner posts of every cabinet', () => {
    for (const [id, d] of entries.filter(([, x]) => x.rack!.frame === 'cabinet')) {
      expect(d.w, id).toBeGreaterThanOrEqual(0.6);
      const posts = d.parts.filter((p) => p.s[0] === 0.04 && p.s[2] === 0.04 && p.s[1] > 0.5);
      expect(posts.length, id).toBe(4);
      for (const p of posts)
        expect(Math.abs(p.p[0]) - 0.02, id).toBeGreaterThanOrEqual(RAIL_OPENING_M / 2);
      expect(d.rack!.doors?.sides, id).toBe(true);
      expect(d.rack!.doors?.front, id).toBe('mesh');
      expect(d.rack!.doors?.rear, id).toBe('mesh');
    }
  });

  it('keeps the rail planes inside the cabinet', () => {
    for (const [id, d] of entries) {
      const r = d.rack!;
      expect(r.front, id).toBeLessThanOrEqual(d.d / 2);
      expect(r.front - r.depth, id).toBeGreaterThanOrEqual(-d.d / 2 - 1e-9);
    }
  });

  it('flags the 600 mm deep cabinets as too shallow for a 0.65 m server and fits it in the others', () => {
    const deepest = Math.max(
      ...Object.values(RACK_GEAR)
        .filter((g) => g.gear!.width === '19' && g.gear!.role === 'server')
        .map((g) => g.d),
    );
    expect(deepest).toBeCloseTo(0.65, 6);
    for (const [id, d] of entries.filter(([, x]) => x.rack!.frame === 'cabinet')) {
      const fits = d.rack!.depth >= deepest;
      expect(fits, id).toBe(d.d >= 0.8);
    }
  });

  it('describes the frames: wall enclosures swing with glass, mini racks are 10 inch, open frames have no doors', () => {
    for (const [id, d] of entries) {
      const r = d.rack!;
      if (r.frame === 'wall') expect(r.doors, id).toMatchObject({ swing: true, front: 'glass' });
      if (r.frame === 'mini') expect(r.width, id).toBe('10');
      else expect(r.width, id).toBe('19');
      if (r.frame === 'open2' || r.frame === 'open4' || r.frame === 'mini')
        expect(r.doors, id).toBeUndefined();
    }
  });

  it('keeps the part count in budget and marks U ticks and fan cut-outs as trims', () => {
    for (const [id, d] of entries) {
      expect(d.parts.length, id).toBeLessThanOrEqual(60);
      expect(d.parts.filter((p) => !p.detail).length, id).toBeLessThanOrEqual(25);
    }
    expect(RACKS.rk_cab_42u_600x1000.parts.filter((p) => p.detail === 1).length).toBeGreaterThan(
      14,
    );
  });
});
