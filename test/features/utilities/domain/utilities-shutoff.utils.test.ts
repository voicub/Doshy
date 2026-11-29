import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  closedValves,
  mediumOfAlert,
  shutoffTarget,
  suggestShutoff,
  valveCall,
  valveState,
} from '@/features/utilities/domain/utilities-shutoff.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';

const plan: Plan = {
  walls: [],
  openings: [],
  rooms: [{ id: 'kitchen', name: 'Kitchen', x: 0, y: 0, w: 5, h: 4, floor: 'tile', color: '#fff' }],
  items: [
    {
      id: 'sensor',
      kind: 'sensor',
      entity: 'binary_sensor.leak',
      x: 4,
      y: 1,
      w: 0.1,
      d: 0.1,
      h: 0.1,
      rot: 0,
    },
    {
      id: 'main',
      kind: 'ut_water_main',
      entity: 'valve.main',
      x: 0,
      y: 1,
      w: 0.2,
      d: 0.2,
      h: 0.2,
      rot: 0,
    },
  ],
  utilities: [
    {
      id: 'supply',
      kind: 'cold',
      pts: [
        { x: 0, y: 1 },
        { x: 4, y: 1 },
      ],
    },
  ],
};
const state = (value: string): Record<string, HAState> => ({
  'valve.main': { entity_id: 'valve.main', state: value, attributes: {} },
});

test('a moving valve never counts as a confirmed shutoff or safe reopening', () => {
  for (const value of ['closing', 'opening', 'unavailable', 'unknown']) {
    assert.equal(valveState('valve.main', state(value)), 'unknown');
    assert.equal(closedValves(plan, state(value)).size, 0);
    assert.equal(
      suggestShutoff(plan, state(value), { medium: 'water', itemId: 'sensor' })?.reopen.length,
      0,
    );
  }
  assert.equal(
    suggestShutoff(plan, state('closed'), { medium: 'water', itemId: 'sensor' })?.reopen[0]?.entity,
    'valve.main',
  );
});

test('external shutoff suggestions resolve only placed sensors or rooms and infer the safety medium', () => {
  assert.deepEqual(shutoffTarget(plan, {}, 'binary_sensor.leak'), {
    medium: 'water',
    alert: 'leak',
    itemId: 'sensor',
  });
  assert.deepEqual(shutoffTarget(plan, {}, 'KITCHEN'), {
    medium: 'water',
    alert: 'leak',
    roomId: 'kitchen',
  });
  assert.equal(shutoffTarget(plan, {}, 'switch.unplaced'), null);
  for (const [device_class, alert] of [
    ['smoke', 'smoke'],
    ['gas', 'gas'],
    ['carbon_monoxide', 'co'],
  ]) {
    const states = {
      'binary_sensor.leak': {
        entity_id: 'binary_sensor.leak',
        state: 'on',
        attributes: { device_class },
      },
    };
    assert.deepEqual(shutoffTarget(plan, states, 'sensor'), {
      medium: 'gas',
      alert,
      itemId: 'sensor',
    });
  }
});

test('only a valve or a switch is ever operated, with the four allowlisted calls', () => {
  assert.deepEqual(valveCall('valve.main', 'close'), {
    domain: 'valve',
    service: 'close_valve',
    entity_id: 'valve.main',
  });
  assert.deepEqual(valveCall('valve.main', 'open'), {
    domain: 'valve',
    service: 'open_valve',
    entity_id: 'valve.main',
  });
  assert.deepEqual(valveCall('switch.shutoff', 'close'), {
    domain: 'switch',
    service: 'turn_off',
    entity_id: 'switch.shutoff',
  });
  assert.deepEqual(valveCall('switch.shutoff', 'open'), {
    domain: 'switch',
    service: 'turn_on',
    entity_id: 'switch.shutoff',
  });
  for (const entity of [
    'cover.garage',
    'lock.front',
    'light.hall',
    'sensor.flow',
    'climate.boiler',
    undefined,
  ])
    assert.equal(valveCall(entity, 'close'), null, String(entity));
});

test('an alert is a threat to the water or the gas supply, and anything else has nothing to shut off', () => {
  assert.equal(mediumOfAlert('leak'), 'water');
  for (const kind of ['gas', 'co', 'smoke'] as const) assert.equal(mediumOfAlert(kind), 'gas');
  assert.equal(mediumOfAlert('door' as never), undefined);
});

test('a shut valve is offered for reopening, and an open one for closing', () => {
  const open = suggestShutoff(plan, state('open'), { medium: 'water', itemId: 'sensor' });
  assert.deepEqual(
    open?.close.map((v) => v.itemId),
    ['main'],
  );
  assert.equal(open?.reopen.length, 0);
  assert.match(open?.question ?? '', /^Close the /);
  const shut = suggestShutoff(plan, state('closed'), { medium: 'water', itemId: 'sensor' });
  assert.equal(shut?.close.length, 0);
  assert.equal(shut?.question, '');
});

test('nothing is offered without pipes, or for a sensor in no room that is far from every pipe', () => {
  assert.equal(
    suggestShutoff({ ...plan, utilities: undefined }, state('open'), {
      medium: 'water',
      itemId: 'sensor',
    }),
    null,
  );
  assert.equal(
    suggestShutoff(plan, state('open'), { medium: 'gas', itemId: 'sensor' }),
    null,
    'the pipe is water, not gas',
  );
  assert.equal(suggestShutoff(plan, state('open'), { medium: 'water', roomId: 'nowhere' }), null);
});
