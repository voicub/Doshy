import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RackServices from '@/features/racks/presentation/rack-inspector-services';
import EntityPicker from '@/features/devices/presentation/entity-picker';
import RackGear from '@/features/racks/presentation/rack-inspector-gear';
import { useStore } from '@/features/plans/application/plans.store';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { gearItem } from '@test/features/racks/domain/rack-core.fixture';

const barometer: HAState = {
  entity_id: 'sensor.balcony_pressure',
  state: '1013',
  attributes: {
    friendly_name: 'Balcony barometer',
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  },
};

// Server rendering reads the store's initial state, so the barometer goes there.
Object.assign(useStore.getInitialState(), { states: { [barometer.entity_id]: barometer } });

const item = gearItem('g', 'rg_ups_2u', { rack: 'r', u: 1 });

describe('rack entity pickers', () => {
  it('can offer barometers when asked (the fixture reaches the group)', () => {
    const out = renderToStaticMarkup(
      createElement(EntityPicker, {
        label: 'x',
        domains: ['sensor'],
        onChange: () => undefined,
        pressure: true,
      }),
    );
    expect(out).toContain('Pressure sensors');
  });

  it('do not offer barometers as the status entity of a service', () => {
    expect(renderToStaticMarkup(createElement(RackServices, { item }))).not.toContain(
      'Pressure sensors',
    );
  });

  it('do not offer barometers as the Home Assistant entity of a device', () => {
    expect(renderToStaticMarkup(createElement(RackGear, { item }))).not.toContain(
      'Pressure sensors',
    );
  });
});
