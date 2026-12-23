import { expect, test } from 'vitest';
import { HUMIDIFIER_SPEC } from '@/features/lovelace/domain/doshy-humidifier.spec';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  comfortOf,
  companionsOf,
  humidifierModel,
  humidifierTone,
  parseComfort,
} from '@/features/lovelace/domain/lovelace-humidifier.utils';
import { humidityDialMarkup } from '@/features/lovelace/presentation/humidifier-dial.runtime';
import {
  compactMarkup,
  ringExtras,
  statMarkup,
  tilesMarkup,
  type HumView,
} from '@/features/lovelace/presentation/humidifier-views.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const dry = (state: string, extra: Record<string, unknown> = {}) =>
  ent('humidifier.o', state, {
    friendly_name: 'Office dehumidifier',
    device_class: 'dehumidifier',
    min_humidity: 30,
    max_humidity: 80,
    humidity: 50,
    current_humidity: 63,
    action: 'drying',
    mode: 'normal',
    available_modes: ['normal', 'boost'],
    ...extra,
  });

const SENSORS: HassStates = statesOf(
  ent('sensor.p', '412', { unit_of_measurement: 'W' }),
  ent('binary_sensor.tank', 'on'),
  ent('switch.plug', 'off'),
);

function build(entity: HassEntity | undefined, cfg: Record<string, unknown> = {}) {
  const config: { type: string } & Record<string, unknown> = {
    type: 'custom:doshy-humidifier',
    entity: 'humidifier.o',
    ...cfg,
  };
  const states = { ...SENSORS, ...(entity ? statesOf(entity) : {}) };
  const ctx = new CardContext(config, states, HUMIDIFIER_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  const model = humidifierModel('humidifier.o', entity, {
    min: config.min,
    max: config.max,
    step: config.step,
  });
  const band = parseComfort(config.comfort);
  const view: HumView = {
    model,
    tone: humidifierTone(model),
    target: model.target,
    band,
    comfort: band ? comfortOf(model.current, band) : null,
    showCurrent: true,
    showSteps: true,
    companions: companionsOf(
      config as never,
      (id) => states[id],
      (id) => states[id]?.state ?? '',
    ),
    show: { power: true, modes: true, chips: true },
    trend: '',
    cardAct: '',
  };
  return { ctx, view };
}

test('the ring shows the status word, the target, the reading and a slider you can drive', () => {
  const { ctx, view } = build(dry('on'));
  const html = humidityDialMarkup(ctx, view, true);
  expect(html).toContain('Drying');
  expect(html).toContain('data-v="target">50<');
  expect(html).toContain('Now 63 %');
  expect(html).toContain('role="slider"');
  expect(html).toContain('aria-valuemin="30"');
  expect(html).toContain('aria-valuemax="80"');
  expect(html).toContain('aria-valuenow="50"');
  expect(html).toContain('data-drag');
  expect(html).toContain('class="dial-ring"');
  expect(html).toContain('d-band');
  expect(html).toContain('data-h="target"');
  expect(html).toContain('aura active');
  expect(html).toContain('data-step="-1"');
});

test('off and unavailable show plain words, no handle, no drag and no step you can press', () => {
  const offCard = build(dry('off', { action: 'off' }));
  const off = humidityDialMarkup(offCard.ctx, offCard.view, true);
  expect(off).toContain('Off');
  expect(off).not.toContain('data-drag');
  expect(off).not.toContain('data-h="target"');
  expect(off).toContain('disabled');
  expect(off).toContain('role="img"');
  const gone = build(ent('humidifier.o', 'unavailable'));
  const html = humidityDialMarkup(gone.ctx, gone.view, true);
  expect(html).toContain('Unavailable');
  expect(html).not.toContain('data-drag');
});

test('a card element hidden by config is gone, and a rule restyles an element', () => {
  const hidden = build(dry('on'), {
    elements: { band: { visible: false }, marker: { visible: false }, step: { visible: false } },
  });
  const html = humidityDialMarkup(hidden.ctx, hidden.view, true);
  expect(html).not.toContain('d-band');
  expect(html).not.toContain('d-marker');
  expect(html).not.toContain('data-step');
  const styled = build(dry('on'), {
    rules: [
      {
        entity: 'humidifier.o',
        attribute: 'action',
        operator: '=',
        value: 'drying',
        element: 'status',
        style: { color: '#ff0000' },
      },
    ],
  });
  expect(humidityDialMarkup(styled.ctx, styled.view, true)).toMatch(/d-status[^>]*#ff0000/);
});

test('under the ring: the power button, the comfort word, the modes and the companions', () => {
  const { ctx, view } = build(dry('on'), {
    power: 'sensor.p',
    tank_full: 'binary_sensor.tank',
    plug: 'switch.plug',
  });
  const html = ringExtras(ctx, view);
  expect(html).toContain('data-hact="power"');
  expect(html).toContain('aria-label="Turn off"');
  expect(html).toContain('Too humid');
  expect(html).toContain('data-mode="boost"');
  expect(html).toMatch(/data-mode="normal"[^>]*aria-pressed="true"/);
  expect(html).toContain('aria-label="Power 412"');
  expect(html).toContain('Full');
  expect(html).toContain('data-hact="plug"');
  // a chip that is not the plug is a details button by data-act
  expect(html).toContain('data-act="chip"');
});

test('a device with no modes has no mode row; an off device has its modes disabled', () => {
  const none = build(dry('on', { available_modes: undefined, mode: undefined }));
  expect(ringExtras(none.ctx, none.view)).not.toContain('data-mode');
  const off = build(dry('off'));
  expect(ringExtras(off.ctx, off.view)).toMatch(/data-mode="normal"[^>]*disabled/);
});

test('the comfort word can be switched off, and a changed band changes the word', () => {
  const none = build(dry('on'), { comfort: [40, 70] });
  expect(ringExtras(none.ctx, none.view)).toContain('Comfortable');
  const dryRoom = build(dry('on', { current_humidity: 30 }), { comfort: [40, 60] });
  expect(ringExtras(dryRoom.ctx, dryRoom.view)).toContain('Too dry');
});

test('compact is one row with the name, the readings, plus, minus and power', () => {
  const { ctx, view } = build(dry('on'));
  const html = compactMarkup(ctx, view);
  expect(html).toContain('Office dehumidifier');
  expect(html).toContain('Drying \u00b7 63 % now \u00b7 target 50 %');
  expect(html).toContain('data-step="1"');
  expect(html).toContain('data-hact="power"');
  const sw = build(ent('humidifier.o', 'on'), {});
  expect(
    compactMarkup(sw.ctx, { ...sw.view, model: { ...sw.view.model, kind: 'switch' } }),
  ).not.toContain('data-step');
});

test('stat shows the big reading, the band bar, the trend and no unescaped text', () => {
  const { ctx, view } = build(dry('on', { friendly_name: '<b>x</b>' }));
  const html = statMarkup(ctx, { ...view, trend: '<svg class="sp-svg"></svg>' });
  expect(html).toContain('>63<');
  expect(html).toContain('Too humid');
  expect(html).toContain('class="hm-bar');
  expect(html).toContain('hm-tick');
  expect(html).toContain('sp-svg');
  expect(html).not.toContain('<b>x</b>');
  expect(html).toContain('&lt;b&gt;x');
});

test('tiles: reading, target with steps, state with power, a tile per companion; the power tile is not a details button', () => {
  const { ctx, view } = build(dry('on'), { power: 'sensor.p', tank_full: 'binary_sensor.tank' });
  const html = tilesMarkup(ctx, view);
  expect(html).toContain('>Now<');
  expect(html).toContain('>Target<');
  expect(html).toContain('data-step="1"');
  expect(html).toContain('>State<');
  expect(html).toContain('>Power<');
  expect(html).toContain('>Tank<');
  // the State tile holds the power button: it has no data-act of its own
  const state = html.split('<div ').find((d) => d.includes('>State<')) ?? '';
  expect(state).not.toContain('data-act');
  expect(state).toContain('data-hact="power"');
});

test('a plain switch has no target tile and a missing sensor reads as not found', () => {
  const sw = build(ent('humidifier.o', 'on'), { power: 'sensor.missing' });
  const html = tilesMarkup(sw.ctx, { ...sw.view, model: { ...sw.view.model, kind: 'switch' } });
  expect(html).not.toContain('>Target<');
  expect(html).toContain('Not found');
});
