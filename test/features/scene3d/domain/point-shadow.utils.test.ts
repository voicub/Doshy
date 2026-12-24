import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { cleanPiece, syncCatalog } from '@/features/catalog/domain/custom-catalog.utils';
import {
  NO_SHADOW,
  SHADOW_EVERY,
  SHADOW_EVERY_EDIT,
  emitsLight,
  lampRank,
  pointShadowIds,
} from '@/features/scene3d/domain/point-shadow.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { makeItem } from '@test/features/plans/domain/plan.fixture';

/** A light entity of a catalog kind, at its own catalog height. */
const lamp = (
  id: string,
  kind: string,
  entity = `light.${id}`,
  overrides: Partial<Item> = {},
): Item => makeItem({ id, kind, entity, h: CATALOG[kind].h, ...overrides });

describe('emitsLight', () => {
  const def = CATALOG.ceiling_light;

  it('is true for a light entity and for a switch or media player drawn with a glow', () => {
    expect(emitsLight('light.hall', def, 'ceiling_light')).toBe(true);
    expect(emitsLight('switch.hall', def, 'ceiling_light')).toBe(true);
    expect(emitsLight('media_player.tv', CATALOG.besta_tv, 'besta_tv')).toBe(true);
  });

  it('is false for a speaker kind, for other domains and for a piece with no entity', () => {
    expect(emitsLight('media_player.echo', CATALOG.echo_dot, 'echo_dot')).toBe(false);
    expect(emitsLight('sensor.temp', def, 'ceiling_light')).toBe(false);
    expect(emitsLight(undefined, def, 'ceiling_light')).toBe(false);
  });

  it('is false for a switch drawn without a light', () => {
    expect(emitsLight('switch.plug', CATALOG.ektorp, 'ektorp')).toBe(false);
  });
});

describe('pointShadowIds and lampRank', () => {
  it('gives ceiling fixtures the first places and lamps without an entity none', () => {
    const items = [
      lamp('floor', 'floor_lamp'),
      lamp('ceiling', 'ceiling_light'),
      makeItem({ id: 'plain', kind: 'ceiling_light', h: CATALOG.ceiling_light.h }),
    ];
    expect(lampRank(items, 'ceiling')).toBe(0);
    expect(lampRank(items, 'floor')).toBe(1);
    expect(lampRank(items, 'plain')).toBe(Infinity);
    expect(lampRank(items, 'missing')).toBe(Infinity);
  });

  it('lets only the first nine lamps cast a shadow, ceiling fixtures before the others', () => {
    const items = [
      ...Array.from({ length: 6 }, (_, i) => lamp(`f${i}`, 'floor_lamp')),
      ...Array.from({ length: 6 }, (_, i) => lamp(`c${i}`, 'ceiling_light')),
    ];
    const ids = pointShadowIds(items);
    expect(ids.size).toBe(9);
    for (let i = 0; i < 6; i++) expect(ids.has(`c${i}`)).toBe(true);
    expect([...ids].filter((id) => id.startsWith('f'))).toHaveLength(3);
    expect(lampRank(items, 'f5')).toBe(11);
  });

  it('raises a lamp by its elevation when deciding whether it hangs from a ceiling', () => {
    const low = lamp('low', 'floor_lamp', 'light.low', { elev: 0 });
    const high = lamp('high', 'floor_lamp', 'light.high', { elev: 1 });
    const items = [low, high];
    expect(lampRank(items, 'high')).toBe(0);
    expect(lampRank(items, 'low')).toBe(1);
  });

  it('answers the same set for the same items array and works again for a new one', () => {
    const items = [lamp('a', 'ceiling_light')];
    expect(pointShadowIds(items)).toBe(pointShadowIds(items));
    expect(pointShadowIds([...items, lamp('b', 'ceiling_light')]).size).toBe(2);
  });
});

describe('the shadow knobs', () => {
  it('redraws the shadow of a lamp less often in the live view than while editing', () => {
    expect(SHADOW_EVERY).toBeGreaterThan(SHADOW_EVERY_EDIT);
  });

  it('has a depth material that draws nothing', () => {
    expect(NO_SHADOW.fragmentShader).toContain('discard');
  });
});

describe('a fan switch drawn as a ceiling light is no lamp', () => {
  const def = CATALOG.ceiling_light;
  const fan = {
    entity_id: 'switch.bathroom_switch_left',
    state: 'on',
    attributes: { friendly_name: 'Fan' },
  };
  const light = {
    entity_id: 'switch.bathroom_switch_right',
    state: 'on',
    attributes: { friendly_name: 'Light' },
  };

  it('casts no pool and no point light, while the Light gang next to it still does', () => {
    expect(emitsLight(fan.entity_id, def, 'ceiling_light', fan)).toBe(false);
    expect(emitsLight(light.entity_id, def, 'ceiling_light', light)).toBe(true);
    expect(emitsLight(fan.entity_id, def, 'ceiling_light')).toBe(true); // no name known: the old rule
  });

  it('does not take a place in line for a point light', () => {
    const items = [
      lamp('fan', 'ceiling_light', fan.entity_id),
      lamp('light', 'ceiling_light', light.entity_id),
    ];
    const states = { [fan.entity_id]: fan, [light.entity_id]: light };
    expect(lampRank(items, 'fan', states)).toBe(Infinity);
    expect(lampRank(items, 'light', states)).toBe(0);
    expect(pointShadowIds(items, states).has('fan')).toBe(false);
  });
});

describe('lights made from models share the same budget as catalog lamps', () => {
  const piece = (name: string, role: 'floor' | 'pendant', h: number) =>
    cleanPiece({
      kind: `my_${name}_abcd`,
      name,
      w: 0.3,
      d: 0.3,
      h,
      model: { id: `m_${name}`, ext: 'glb', bytes: 10 },
      light: { y: h * 0.4, color: '#ffd9a0', role },
      glow: ['Shade'],
      at: 1,
    })!;
  const floor = piece('floorlamp', 'floor', 1.5);
  const pendant = piece('pendantlamp', 'pendant', 0.4);

  beforeAll(() => syncCatalog(CATALOG, [floor, pendant], []));
  afterAll(() => syncCatalog(CATALOG, [], []));

  it('a model light linked to a light entity emits like a catalog lamp, and one with no link does not', () => {
    expect(emitsLight('light.x', CATALOG[floor.kind], floor.kind)).toBe(true);
    expect(emitsLight(undefined, CATALOG[floor.kind], floor.kind)).toBe(false);
  });

  it('ranks a model pendant hung under the ceiling before a model floor lamp, by its elevation', () => {
    const items = [
      lamp('floor', floor.kind, 'light.floor', { h: 1.5 }),
      lamp('pendant', pendant.kind, 'light.pendant', { h: 0.4, elev: 2.1 }),
      lamp('catalog', 'floor_lamp'),
    ];
    expect(lampRank(items, 'pendant')).toBe(0);
    expect(lampRank(items, 'floor')).toBeLessThan(Infinity);
    expect(new Set(items.map((i) => lampRank(items, i.id))).size).toBe(3);
  });

  it('twenty model lights and twenty catalog lamps take twenty places each in one line, and only nine cast a shadow', () => {
    const models = Array.from({ length: 20 }, (_, i) =>
      lamp(`m${i}`, i % 2 ? floor.kind : pendant.kind, `light.m${i}`, {
        h: i % 2 ? 1.5 : 0.4,
        elev: i % 2 ? 0 : 2.1,
      }),
    );
    const catalog = Array.from({ length: 20 }, (_, i) => lamp(`c${i}`, 'floor_lamp'));
    const items = [...models, ...catalog];
    const ranks = items.map((i) => lampRank(items, i.id));
    expect(new Set(ranks).size).toBe(40); // one place each: the tiers' pointLights count cuts the line, whatever drew the lamp
    expect(Math.max(...ranks)).toBe(39);
    expect(pointShadowIds(items).size).toBe(9);
    // the ten model pendants hang from the ceiling, so they come first
    for (const i of models.filter((_, n) => n % 2 === 0))
      expect(lampRank(items, i.id)).toBeLessThan(10);
  });
});
