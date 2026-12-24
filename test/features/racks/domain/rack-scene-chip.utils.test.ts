import { describe, expect, it } from 'vitest';
import { rackChipOf } from '@/features/racks/domain/rack-scene-chip.utils';
import { rackItem } from '@test/features/racks/domain/rack-core.fixture';
import { st } from '@test/features/racks/domain/rack-import.fixture';

const LIGHT = 'light.rack_led';
const FRONT = 'binary_sensor.rack_front';
const REAR = 'binary_sensor.rack_rear';

const rack = (rackMeta: object) =>
  rackItem('r', 'rk_cab_42u_800x1000', 0, 0, 0, { gear: { label: 'Core' }, rack: rackMeta });

describe('rackChipOf', () => {
  it('is null for a rack with no light entity and no open door', () => {
    expect(rackChipOf(rack({}), {})).toBeNull();
    expect(rackChipOf(rack({ door: FRONT }), { [FRONT]: st(FRONT, 'off') })).toBeNull();
  });

  it('names the entity a tap switches and the light state in the label', () => {
    const on = rackChipOf(rack({ light: { entity: LIGHT } }), {
      [LIGHT]: st(LIGHT, 'on', { rgb_color: [10, 20, 30] }),
    });
    expect(on?.light).toEqual({ entity: LIGHT, state: 'on', rgb: [10, 20, 30] });
    expect(on?.label).toBe('Core: light on');
    const off = rackChipOf(rack({ light: { entity: LIGHT } }), { [LIGHT]: st(LIGHT, 'off') });
    expect(off?.light?.state).toBe('off');
    expect(off?.label).toBe('Core: light off');
  });

  it('says plainly when the light does not answer (missing, unavailable or unknown)', () => {
    for (const states of [
      {},
      { [LIGHT]: st(LIGHT, 'unavailable') },
      { [LIGHT]: st(LIGHT, 'unknown') },
    ])
      expect(rackChipOf(rack({ light: { entity: LIGHT } }), states)?.label).toBe(
        'Core: light not answering',
      );
  });

  it('uses the strip colour when the light gives none, and the warm white without either', () => {
    const own = rackChipOf(rack({ light: { entity: LIGHT, color: '#112233' } }), {
      [LIGHT]: st(LIGHT, 'on'),
    });
    expect(own?.light?.rgb).toEqual([17, 34, 51]);
    const dflt = rackChipOf(rack({ light: { entity: LIGHT } }), { [LIGHT]: st(LIGHT, 'on') });
    expect(dflt?.light?.rgb).toEqual([255, 199, 143]);
  });

  it('lists the doors a contact reports open, front then rear', () => {
    const meta = { door: FRONT, rearDoor: REAR };
    const chip = (front: string, rear: string) =>
      rackChipOf(rack(meta), { [FRONT]: st(FRONT, front), [REAR]: st(REAR, rear) });
    expect(chip('on', 'off')?.open).toEqual(['Front door']);
    expect(chip('on', 'off')?.label).toBe('Core: front door open');
    expect(chip('off', 'on')?.open).toEqual(['Rear door']);
    expect(chip('on', 'on')?.open).toEqual(['Front door', 'Rear door']);
  });

  it('a door that does not answer is not open and raises nothing by itself', () => {
    expect(rackChipOf(rack({ door: FRONT }), { [FRONT]: st(FRONT, 'unavailable') })).toBeNull();
    expect(rackChipOf(rack({ door: FRONT }), {})).toBeNull();
  });

  it('puts the light and the open door in one label', () => {
    const chip = rackChipOf(rack({ light: { entity: LIGHT }, door: FRONT }), {
      [LIGHT]: st(LIGHT, 'on'),
      [FRONT]: st(FRONT, 'on'),
    });
    expect(chip?.label).toBe('Core: light on, front door open');
    expect(chip?.open).toEqual(['Front door']);
  });

  it('does not read the colour or the doors of a rack that links nothing', () => {
    expect(rackChipOf(rackItem('r'), { [LIGHT]: st(LIGHT, 'on') })).toBeNull();
  });
});
