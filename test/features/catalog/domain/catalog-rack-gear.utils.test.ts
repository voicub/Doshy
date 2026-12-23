import { describe, expect, it } from 'vitest';
import { RACK_GEAR } from '@/features/catalog/domain/catalog-rack-gear.utils';
import { RACKS } from '@/features/catalog/domain/catalog-racks.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { MINI_RAIL_M, RAIL_OPENING_M, U_GAP_M, U_M } from '@/features/racks/domain/rack.model';
import { gearLeds } from '@/features/racks/domain/rack-leds.utils';

const entries = Object.entries(RACK_GEAR);
const WIDTH = { '19': RAIL_OPENING_M, '10': MINI_RAIL_M, half: RAIL_OPENING_M / 2 };
const TOL = 0.005;

describe('the rack equipment kinds', () => {
  it('has unique rg_ ids that are registered in the catalog and never clash with racks', () => {
    expect(entries.length).toBeGreaterThan(40);
    for (const [id] of entries) {
      expect(id.startsWith('rg_')).toBe(true);
      expect(CATALOG[id]).toBe(RACK_GEAR[id]);
      expect(RACKS[id]).toBeUndefined();
    }
  });

  it('labels and tags every kind, in plain words without dashes', () => {
    for (const [id, d] of entries) {
      expect(d.label, id).toBeTruthy();
      expect(d.tags, id).toBeTruthy();
      expect(d.brand).toBe('Generic');
      expect(d.cat).toBe('Rack');
      expect(`${d.label} ${d.tags}`, id).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('is h = u * U - gap tall and as wide as its row width (a vertical PDU is its own length)', () => {
    for (const [id, d] of entries) {
      const g = d.gear!;
      if (g.u === 0) {
        expect(d.h, id).toBeGreaterThanOrEqual(1.0);
        expect(d.h, id).toBeLessThanOrEqual(1.4);
        expect(d.w, id).toBe(0.05);
        expect(d.d, id).toBe(0.05);
      } else {
        expect(Math.abs(d.h - (g.u * U_M - U_GAP_M)), id).toBeLessThan(0.0001);
        expect(d.w, id).toBeCloseTo(WIDTH[g.width], 6);
      }
    }
  });

  it('keeps every part inside the Def box', () => {
    for (const [id, d] of entries)
      for (const p of d.parts) {
        expect(Math.abs(p.p[0]) + p.s[0] / 2, id).toBeLessThanOrEqual(d.w / 2 + TOL);
        expect(Math.abs(p.p[2]) + p.s[2] / 2, id).toBeLessThanOrEqual(d.d / 2 + TOL);
        expect(p.p[1] - p.s[1] / 2, id).toBeGreaterThanOrEqual(-TOL);
        expect(p.p[1] + p.s[1] / 2, id).toBeLessThanOrEqual(d.h + TOL);
      }
  });

  it('keeps part counts in budget: 60 in all, 25 without small details', () => {
    for (const [id, d] of entries) {
      expect(d.parts.length, id).toBeLessThanOrEqual(60);
      expect(d.parts.filter((p) => !p.detail).length, id).toBeLessThanOrEqual(25);
    }
  });

  it('declares the facts the rack totals need', () => {
    for (const [id, d] of entries) {
      const g = d.gear!;
      if (
        ['server', 'nas', 'ups', 'switch', 'router', 'pi', 'fan', 'kvm', 'fiber', 'ap'].includes(
          g.role,
        )
      )
        expect(g.watts, id).toBeGreaterThan(0);
      if (g.role === 'ups') expect(g.wh, id).toBeGreaterThan(0);
      if (g.role === 'nas') expect(g.drives, id).toBeGreaterThan(0);
      if (g.role === 'switch') expect(g.ports, id).toBeGreaterThan(0);
    }
    expect(RACK_GEAR.rg_switch_8_poe.gear!.poe).toBe(60);
    expect(RACK_GEAR.rg_switch_16_poe.gear!.poe).toBe(135);
    expect(RACK_GEAR.rg_switch_24_poe.gear!.poe).toBe(250);
    expect(RACK_GEAR.rg_switch_24.gear!.poe).toBeUndefined();
  });

  it('covers the asked kinds', () => {
    const roles = new Set(entries.map(([, d]) => d.gear!.role));
    for (const r of [
      'server',
      'router',
      'switch',
      'patch',
      'cable',
      'blank',
      'shelf',
      'ups',
      'pdu',
      'nas',
      'kvm',
      'fan',
      'fiber',
      'pi',
      'ap',
      'unknown',
    ])
      expect(roles.has(r as never), r).toBe(true);
    expect(RACK_GEAR.rg_pdu_0u_12.gear!.u).toBe(0);
    expect(RACK_GEAR.rg_switch_half_8.gear!.width).toBe('half');
    expect(RACK_GEAR.rg_pi_tray_half.gear!.width).toBe('half');
    expect(RACK_GEAR.rg_pi_tray_10_2.gear!.width).toBe('10');
    expect(RACK_GEAR.rg_switch_48.gear!.u).toBe(2);
    expect(RACK_GEAR.rg_unknown_1u).toBeDefined();
  });

  it('never goes deeper than 0.65 m for a 19 inch server', () => {
    const servers = entries.filter(([, d]) => d.gear!.role === 'server' && d.gear!.width === '19');
    expect(Math.max(...servers.map(([, d]) => d.d))).toBeCloseTo(0.65, 6);
    expect(RACK_GEAR.rg_server_1u_short.d).toBeCloseTo(0.45, 6);
  });

  it('turns the fan panel blades about the z axis', () => {
    const spin = RACK_GEAR.rg_fan_1u.parts.filter((p) => p.spin);
    expect(spin.length).toBe(8);
    for (const p of spin) expect(p.spin).toEqual({ axis: 'z', rpm: 900 });
  });

  it('gives every LED a dark housing under it', () => {
    for (const [id, d] of entries)
      for (const l of gearLeds(d)) {
        const hit = d.parts.some(
          (p) =>
            p.detail === 2 &&
            Math.abs(p.p[0] - l.p[0]) <= p.s[0] / 2 &&
            Math.abs(p.p[1] - l.p[1]) <= p.s[1] / 2 &&
            Math.abs(p.p[2] + p.s[2] / 2 - d.d / 2) < 0.001,
        );
        expect(hit, `${id} ${l.kind} ${l.i}`).toBe(true);
      }
  });
});
