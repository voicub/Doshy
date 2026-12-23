import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  DEFAULT_STRIP_COLOR,
  STRIP_T,
  hasStrip,
  lightLook,
  lightStateOf,
  stripColor,
  stripSegments,
  suggestLightEntity,
} from '@/features/racks/domain/rack-light.utils';
import { rackDefOf } from '@/features/racks/domain/rack-geometry.utils';
import { RACK_LIGHT_STYLES } from '@/features/racks/domain/rack.model';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const LIGHT = 'light.rack_led';
const states = (state: string, attributes = {}) => ({ [LIGHT]: st(LIGHT, state, attributes) });

describe('lightStateOf', () => {
  it('reads on with brightness, colour, temperature and effect', () => {
    const r = lightStateOf(
      LIGHT,
      states('on', { brightness: 128, rgb_color: [10, 20, 300], effect: 'Rainbow' }),
    );
    expect(r).toMatchObject({ state: 'on', rgb: [10, 20, 255], effect: 'Rainbow' });
    expect(r.brightness).toBeCloseTo(0.502, 3);
  });

  it('turns mireds into kelvin and prefers color_temp_kelvin', () => {
    expect(lightStateOf(LIGHT, states('on', { color_temp: 250 })).kelvin).toBe(4000);
    expect(
      lightStateOf(LIGHT, states('on', { color_temp_kelvin: 2700, color_temp: 250 })).kelvin,
    ).toBe(2700);
  });

  it('on without brightness is full; effect none or Solid is no effect', () => {
    expect(lightStateOf(LIGHT, states('on', { effect: 'None' }))).toEqual({
      state: 'on',
      brightness: 1,
    });
    expect(lightStateOf(LIGHT, states('on', { effect: 'Solid' })).effect).toBeUndefined();
  });

  it('off, unavailable, unknown and a missing entity', () => {
    expect(lightStateOf(LIGHT, states('off')).state).toBe('off');
    expect(lightStateOf(LIGHT, states('unavailable')).state).toBe('unavailable');
    expect(lightStateOf(LIGHT, states('unknown')).state).toBe('unavailable');
    expect(lightStateOf(LIGHT, {}).state).toBe('unavailable');
  });

  it('no entity at all (a guest, or a strip set by colour only) reads as on', () => {
    expect(lightStateOf(undefined, {})).toEqual({ state: 'on', brightness: 1 });
  });
});

describe('stripColor', () => {
  it('rgb wins, then colour temperature, then the fallback colour', () => {
    expect(stripColor({ state: 'on', brightness: 1, rgb: [1, 2, 3], kelvin: 2000 }).rgb).toEqual([
      1, 2, 3,
    ]);
    expect(stripColor({ state: 'on', brightness: 1, kelvin: 6600 }).rgb).toEqual([255, 255, 255]);
    expect(stripColor({ state: 'on', brightness: 1 }, '#0000ff').rgb).toEqual([0, 0, 255]);
    expect(stripColor({ state: 'on', brightness: 1 }).rgb).toEqual([255, 199, 143]);
    expect(DEFAULT_STRIP_COLOR).toBe('#ffc78f');
  });

  it('a warm temperature is redder than a cool one', () => {
    const warm = stripColor({ state: 'on', brightness: 1, kelvin: 2200 }).rgb;
    const cool = stripColor({ state: 'on', brightness: 1, kelvin: 6500 }).rgb;
    expect(warm[2]).toBeLessThan(cool[2]);
    expect(warm[0]).toBeGreaterThanOrEqual(warm[2]);
  });

  it('brightness is the strength, never fully dark while on', () => {
    expect(stripColor({ state: 'on', brightness: 0.5 }).intensity).toBe(0.5);
    expect(stripColor({ state: 'on', brightness: 0.01 }).intensity).toBeGreaterThan(0.05);
  });

  it('off is dark and unavailable a dim grey', () => {
    expect(stripColor({ state: 'off', brightness: 0 })).toEqual({ rgb: [0, 0, 0], intensity: 0 });
    const u = stripColor({ state: 'unavailable', brightness: 0 });
    expect(u.rgb[0]).toBe(u.rgb[1]);
    expect(u.intensity).toBeGreaterThan(0);
    expect(u.intensity).toBeLessThan(0.5);
  });

  it('a damaged fallback falls back to warm white', () => {
    expect(stripColor({ state: 'on', brightness: 1 }, 'red').rgb).toEqual([255, 199, 143]);
  });
});

describe('stripSegments', () => {
  const racks = Object.entries(CATALOG).filter(([, d]) => d.rack);

  it.each(RACK_LIGHT_STYLES)(
    'every %s box of every rack kind lies inside the rack box',
    (style) => {
      expect(racks.length).toBeGreaterThan(10);
      for (const [kind, def] of racks) {
        const spec = rackDefOf(kind)?.rack;
        if (!spec) throw new Error(kind);
        const boxes = stripSegments(spec, style);
        expect(boxes.length).toBeGreaterThan(0);
        for (const { c, s } of boxes) {
          expect(Math.abs(c[0]) + s[0] / 2, kind).toBeLessThanOrEqual(def.w / 2 + 1e-9);
          expect(Math.abs(c[2]) + s[2] / 2, kind).toBeLessThanOrEqual(def.d / 2 + 1e-9);
          expect(c[1] - s[1] / 2, kind).toBeGreaterThanOrEqual(-1e-9);
          expect(c[1] + s[1] / 2, kind).toBeLessThanOrEqual(def.h + 1e-9);
        }
      }
    },
  );

  it('rails sit at half the rail opening: 0.2413 for 19 inch, 0.127 for a mini rack', () => {
    const big = rackDefOf('rk_cab_42u_800x1000')?.rack;
    const mini = racks.find(([, d]) => d.rack?.width === '10')?.[1].rack;
    if (!big || !mini) throw new Error('kinds');
    expect(stripSegments(big, 'front-rails').map((b) => b.c[0])).toEqual([-0.2413, 0.2413]);
    expect(stripSegments(mini, 'front-rails').map((b) => b.c[0])).toEqual([-0.127, 0.127]);
    expect(stripSegments(big, 'front-rails')[0].s[0]).toBe(STRIP_T);
  });

  it('perimeter is four rails and two front edges; top two edges; all is the perimeter plus the back edges', () => {
    const spec = rackDefOf('rk_cab_42u_800x1000')?.rack;
    if (!spec) throw new Error('kind');
    expect(stripSegments(spec, 'front-rails')).toHaveLength(2);
    expect(stripSegments(spec, 'perimeter')).toHaveLength(6);
    expect(stripSegments(spec, 'top')).toHaveLength(2);
    expect(stripSegments(spec, 'all')).toHaveLength(8);
    const front = stripSegments(spec, 'perimeter').filter((b) => b.c[2] > 0).length;
    expect(front).toBe(4);
  });
});

describe('hasStrip and lightLook', () => {
  it('a strip needs an entity, a style or a colour', () => {
    expect(hasStrip(undefined)).toBe(false);
    expect(hasStrip({})).toBe(false);
    expect(hasStrip({ entity: LIGHT })).toBe(true);
    expect(hasStrip({ style: 'top' })).toBe(true);
    expect(hasStrip({ color: '#ff0000' })).toBe(true);
  });

  it('lightLook keeps style and colour and never the entity', () => {
    expect(lightLook({ entity: LIGHT })).toEqual({});
    expect(lightLook({ entity: LIGHT, style: 'top', color: '#FF0000' })).toEqual({
      rack: { light: { style: 'top', color: '#ff0000' } },
    });
    expect(lightLook({ style: 'nope' as never, color: 'red' })).toEqual({});
  });
});

describe('suggestLightEntity', () => {
  const pool = [
    { entity_id: 'light.kitchen', name: 'Kitchen' },
    { entity_id: 'light.rack_led', name: 'Rack LED' },
    { entity_id: 'switch.rack_led_power', name: 'Rack LED power' },
    { entity_id: 'light.lab_strip', name: 'Homelab strip' },
  ];

  it('picks light.* by name, never a switch', () => {
    expect(suggestLightEntity({ name: 'Main rack' }, pool)?.entity_id).toBe('light.rack_led');
    expect(suggestLightEntity({}, [pool[2]])).toBeNull();
  });

  it('knows server rack light and homelab strip', () => {
    expect(
      suggestLightEntity({}, [{ entity_id: 'light.x', name: 'Server rack light' }])?.entity_id,
    ).toBe('light.x');
    expect(suggestLightEntity({}, [pool[3]])?.entity_id).toBe('light.lab_strip');
  });

  it("matches the rack's own label and prefers the same area", () => {
    const list = [
      { entity_id: 'light.a', name: 'Core cabinet glow' },
      { entity_id: 'light.b', name: 'Core cabinet glow 2', area: 'Garage' },
    ];
    expect(suggestLightEntity({ name: 'Core cabinet', area: 'Garage' }, list)?.entity_id).toBe(
      'light.b',
    );
  });

  it('says nothing for a light that does not mention a rack', () => {
    expect(suggestLightEntity({ name: 'Main rack' }, [pool[0]])).toBeNull();
  });
});
