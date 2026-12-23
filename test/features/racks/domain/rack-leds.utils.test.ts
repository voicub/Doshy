import { describe, expect, it } from 'vitest';
import { RACK_GEAR } from '@/features/catalog/domain/catalog-rack-gear.utils';
import { RACKS } from '@/features/catalog/domain/catalog-racks.utils';
import {
  gearLeds,
  ledCount,
  MAX_LEDS,
  type LedKind,
} from '@/features/racks/domain/rack-leds.utils';

const count = (id: string, kind: LedKind) =>
  gearLeds(RACK_GEAR[id]).filter((l) => l.kind === kind).length;

describe('gearLeds', () => {
  it('puts every LED on the faceplate, inside the Def box, 0.5 mm in front', () => {
    for (const [id, d] of Object.entries(RACK_GEAR))
      for (const l of gearLeds(d)) {
        expect(l.p[2], id).toBeCloseTo(d.d / 2 + 0.0005, 6);
        expect(Math.abs(l.p[0]) + l.s[0] / 2, id).toBeLessThanOrEqual(d.w / 2);
        expect(l.p[1] - l.s[1] / 2, id).toBeGreaterThanOrEqual(0);
        expect(l.p[1] + l.s[1] / 2, id).toBeLessThanOrEqual(d.h);
        expect(l.s).toEqual([0.003, 0.002]);
      }
  });

  it('keeps at most 60 LEDs per kind and numbers each kind from 0', () => {
    for (const [id, d] of Object.entries(RACK_GEAR)) {
      const leds = gearLeds(d);
      expect(leds.length, id).toBeLessThanOrEqual(MAX_LEDS);
      expect(ledCount(d)).toBe(leds.length);
      for (const kind of new Set(leds.map((l) => l.kind)))
        expect(
          leds.filter((l) => l.kind === kind).map((l) => l.i),
          id,
        ).toEqual(Array.from({ length: leds.filter((l) => l.kind === kind).length }, (_, i) => i));
    }
  });

  it('follows the role: servers, switches, NAS, UPS, PDU, Pi tray', () => {
    expect(gearLeds(RACK_GEAR.rg_server_1u).map((l) => l.kind)).toEqual([
      'power',
      'activity',
      'alert',
    ]);
    expect(count('rg_switch_24', 'link')).toBe(24);
    expect(count('rg_switch_24', 'power')).toBe(1);
    expect(count('rg_switch_48_poe', 'link')).toBe(48);
    expect(count('rg_router_1u', 'link')).toBe(8);
    expect(count('rg_nas_2u_12bay', 'drive')).toBe(12);
    expect(count('rg_nas_4u_24bay', 'drive')).toBe(24);
    expect(count('rg_nas_2u_8bay', 'activity')).toBe(1);
    expect(count('rg_ups_2u', 'battery')).toBe(5);
    expect(count('rg_ups_3u', 'alert')).toBe(1);
    expect(ledCount(RACK_GEAR.rg_pdu_1u_8)).toBe(1);
    expect(ledCount(RACK_GEAR.rg_pdu_0u_12)).toBe(1);
    expect(count('rg_pi_tray_19', 'power')).toBe(4);
    expect(count('rg_pi_tray_10_2', 'activity')).toBe(2);
  });

  it('has no LEDs on passive pieces', () => {
    for (const id of ['rg_patch_24', 'rg_blank_1u', 'rg_blank_2u', 'rg_shelf_1u', 'rg_cable_1u'])
      expect(ledCount(RACK_GEAR[id]), id).toBe(0);
  });

  it('is empty for a rack or any Def that is not equipment, and memoised per kind', () => {
    expect(gearLeds(RACKS.rk_cab_42u_600x1000)).toEqual([]);
    expect(gearLeds(RACK_GEAR.rg_switch_8)).toBe(gearLeds(RACK_GEAR.rg_switch_8));
  });
});
