import { describe, expect, it } from 'vitest';
import { lightOffer, setRackLightEntity } from '@/features/racks/domain/rack-import-light.utils';
import { emptyPlan, rackItem } from './rack-core.fixture';
import { st } from './rack-import.fixture';

const states = {
  'light.rack_led': st('light.rack_led', 'on', { friendly_name: 'Rack LED' }),
  'light.kitchen': st('light.kitchen', 'on', { friendly_name: 'Kitchen' }),
  'switch.rack_led_power': st('switch.rack_led_power', 'on', { friendly_name: 'Rack LED power' }),
};
const plan = (extra = {}) => emptyPlan([rackItem('r', 'rk_cab_42u_800x1000', 2, 3, 0, extra)]);

describe('lightOffer', () => {
  it('offers the light whose name says rack led, with its friendly name', () => {
    expect(lightOffer(plan(), 'r', states, undefined)).toEqual({
      entity: 'light.rack_led',
      name: 'Rack LED',
    });
  });

  it('offers nothing when the rack has a light, another rack uses it, or the plan links it', () => {
    expect(
      lightOffer(plan({ rack: { light: { entity: 'light.kitchen' } } }), 'r', states, undefined),
    ).toBeNull();
    const other = emptyPlan([
      rackItem('r'),
      rackItem('q', 'rk_cab_42u_800x1000', 5, 3, 0, {
        rack: { light: { entity: 'light.rack_led' } },
      }),
    ]);
    expect(lightOffer(other, 'r', states, undefined)).toBeNull();
    expect(lightOffer(plan({ entity: 'light.rack_led' }), 'r', states, undefined)).toBeNull();
  });

  it('still offers a light a lamp or a cabinet of the room links, but not one a mounted device links', () => {
    const lamp = emptyPlan([
      rackItem('r', 'rk_cab_42u_800x1000', 2, 3, 0),
      { ...rackItem('cab', 'lv_network_cabinet', 5, 3), entity: 'light.rack_led' },
    ]);
    expect(lightOffer(lamp, 'r', states, undefined)?.entity).toBe('light.rack_led');
    const mounted = emptyPlan([
      rackItem('r'),
      { ...rackItem('g', 'rg_ap_tray_1u'), mount: { rack: 'r', u: 3 }, entity: 'light.rack_led' },
    ]);
    expect(lightOffer(mounted, 'r', states, undefined)).toBeNull();
  });

  it('never offers a switch', () => {
    const only = { 'switch.rack_led_power': states['switch.rack_led_power'] };
    expect(lightOffer(plan(), 'r', only, undefined)).toBeNull();
  });
});

describe('setRackLightEntity', () => {
  it('links once and never replaces', () => {
    const linked = setRackLightEntity(
      plan({ rack: { light: { style: 'top' } } }),
      'r',
      'light.rack_led',
    );
    expect(linked?.items[0].rack?.light).toEqual({ style: 'top', entity: 'light.rack_led' });
    expect(setRackLightEntity(linked ?? plan(), 'r', 'light.other')).toBeNull();
    expect(setRackLightEntity(plan(), 'nope', 'light.rack_led')).toBeNull();
  });
});
