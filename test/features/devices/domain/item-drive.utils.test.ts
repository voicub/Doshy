import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { makeHaState } from './ha-state.fixture';
import { makeItem } from '@test/features/plans/domain/plan.fixture';
import type { Def } from '@/features/catalog/domain/catalog.utils';
import { deviceDrive } from '@/features/devices/domain/item-drive.utils';
import type { ItemLive, WashLive } from '@/features/devices/domain/item-live.model';
import type { SensorInfo } from '@/features/devices/domain/sensors.utils';
import { badgeOf } from '@/features/appliances/domain/wash-words.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';

const def = (cat: Def['cat'] = 'Living'): Def => ({
  label: 'Thing',
  brand: 'Generic',
  cat,
  w: 1,
  d: 1,
  h: 1,
  parts: [],
});

type In = Parameters<typeof deviceDrive>[0];
const drive = (over: Partial<In> = {}) =>
  deviceDrive({
    item: makeItem({ kind: 'lamp' }),
    def: def(),
    st: undefined,
    lv: {},
    presence: undefined,
    domain: undefined,
    echo: false,
    ...over,
  });

const sensor = (over: Partial<SensorInfo> = {}): SensorInfo => ({
  kind: 'motion',
  label: 'Motion',
  icon: 'motion',
  color: '#ffffff',
  value: 'Clear',
  anim: 'none',
  alert: false,
  active: false,
  unavailable: false,
  ...over,
});

const wash = (state: string): WashLive => {
  const states = {
    'sensor.wm_state': makeHaState('sensor.wm_state', state),
    'binary_sensor.wm_running': makeHaState('binary_sensor.wm_running', 'off'),
    'sensor.wm_progress': makeHaState('sensor.wm_progress', '10'),
  };
  const view = washView(states, 'wm');
  return { view, badge: badgeOf(view), tint: new Color('#ffffff') };
};

describe('running appliances', () => {
  it('is dark without a state', () => {
    expect(drive()).toMatchObject({ level0: 0, heating: false, media: false, sec: undefined });
  });

  it.each(['on', 'playing', 'cleaning', 'running', 'charging', 'heat', 'fan_only'])(
    'lights up at full level while the state is %s',
    (state) => {
      expect(drive({ st: makeHaState('switch.a', state) }).level0).toBe(1);
    },
  );

  it.each(['off', 'idle', 'unavailable', 'paused'])('stays dark while the state is %s', (state) => {
    expect(drive({ st: makeHaState('switch.a', state) }).level0).toBe(0);
  });

  it('counts someone home as running', () => {
    expect(
      drive({ st: makeHaState('device_tracker.a', 'not_home'), presence: 'home' }).level0,
    ).toBe(1);
    expect(
      drive({ st: makeHaState('device_tracker.a', 'not_home'), presence: 'away' }).level0,
    ).toBe(0);
  });

  it('ignores presence without a state', () => {
    expect(drive({ presence: 'home' }).level0).toBe(0);
  });

  it('follows the running status of a metered plug over the state', () => {
    const run = {
      family: 'kettle',
      status: { state: 'running' },
      watts: 2000,
      running: true,
      steam: true,
      flicker: false,
      pulse: false,
    } satisfies ItemLive['run'];
    expect(drive({ st: makeHaState('switch.a', 'off'), lv: { run } }).level0).toBe(1);
    expect(
      drive({ st: makeHaState('switch.a', 'on'), lv: { run: { ...run, running: false } } }).level0,
    ).toBe(0);
  });
});

describe('echo speakers', () => {
  const echo = (state: string) =>
    drive({ echo: true, domain: 'media_player', st: makeHaState('media_player.echo', state) });

  it('glow fully while playing, dimly when idle and not when anything else', () => {
    expect(echo('playing').level0).toBe(1);
    expect(echo('idle').level0).toBe(0.25);
    expect(echo('off').level0).toBe(0);
    expect(echo('on').level0).toBe(0);
  });

  it('never count as media', () => {
    expect(echo('playing').media).toBe(false);
  });
});

describe('WashData appliances', () => {
  it.each([
    ['running', 1],
    ['paused', 0.55],
    ['finished', 0.4],
    ['interrupted', 0.9],
    ['idle', 0],
  ])('glow at the level of the %s tone', (state, level) => {
    expect(drive({ lv: { wash: wash(state) } }).level0).toBe(level);
  });
});

describe('sensors', () => {
  it('set the level by the sensor', () => {
    expect(drive({ lv: { sensor: sensor({ unavailable: true }) } }).level0).toBe(0.12);
    expect(drive({ lv: { sensor: sensor({ active: true }) } }).level0).toBe(1);
    expect(drive({ lv: { sensor: sensor({ alert: true }) } }).level0).toBe(1);
    expect(drive({ lv: { sensor: sensor() } }).level0).toBe(0.4);
  });

  it('win over the thermostat and the appliance state', () => {
    const d = drive({
      item: makeItem({ kind: 'thermostat_wall' }),
      st: makeHaState('climate.a', 'heat'),
      lv: { sensor: sensor() },
    });
    expect(d.level0).toBe(0.4);
  });
});

describe('thermostats and heaters', () => {
  const thermostat = makeItem({ kind: 'thermostat_wall' });

  it('are lit while the wall thermostat reports anything real', () => {
    expect(drive({ item: thermostat, st: makeHaState('climate.a', 'heat') })).toMatchObject({
      thermo: true,
      level0: 1,
    });
    expect(drive({ item: thermostat, st: makeHaState('climate.a', 'off') }).level0).toBe(0);
    expect(drive({ item: thermostat, st: makeHaState('climate.a', 'unavailable') }).level0).toBe(0);
    expect(drive({ item: thermostat, st: makeHaState('climate.a', 'unknown') }).level0).toBe(0);
    expect(drive({ item: thermostat }).level0).toBe(0);
  });

  it('are heaters by domain or by kind', () => {
    expect(drive({ domain: 'climate' }).heater).toBe(true);
    for (const kind of ['radiator_panel', 'thermostat_wall', 'convector', 'fireplace', 'woodstove'])
      expect(drive({ item: makeItem({ kind }) }).heater).toBe(true);
    expect(drive({ item: makeItem({ kind: 'sofa' }) }).heater).toBe(false);
  });

  it('heat when the hvac action says so', () => {
    const st = makeHaState('climate.a', 'off', { hvac_action: 'heating' });
    expect(drive({ st }).heating).toBe(true);
    expect(drive({ st: makeHaState('sensor.a', 'on', { hvac_action: 'heating' }) }).heating).toBe(
      true,
    );
  });

  it('do not heat when the hvac action says idle', () => {
    expect(
      drive({ domain: 'climate', st: makeHaState('climate.a', 'heat', { hvac_action: 'idle' }) })
        .heating,
    ).toBe(false);
  });

  it('fall back to the state when there is no hvac action', () => {
    for (const state of ['on', 'heat', 'heating'])
      expect(drive({ domain: 'climate', st: makeHaState('climate.a', state) }).heating).toBe(true);
    expect(drive({ domain: 'climate', st: makeHaState('climate.a', 'off') }).heating).toBe(false);
    expect(drive({ domain: 'climate' }).heating).toBe(false);
    expect(drive({ st: makeHaState('switch.a', 'on') }).heating).toBe(false);
  });
});

describe('media', () => {
  it('is a playing media player that is not an echo', () => {
    expect(
      drive({ domain: 'media_player', st: makeHaState('media_player.tv', 'playing') }).media,
    ).toBe(true);
    expect(
      drive({ domain: 'media_player', st: makeHaState('media_player.tv', 'paused') }).media,
    ).toBe(false);
    expect(drive({ domain: 'light', st: makeHaState('light.a', 'playing') }).media).toBe(false);
  });

  it('is a running TV on a metered plug', () => {
    const run = {
      family: 'tv',
      status: { state: 'running' },
      watts: 90,
      running: true,
      steam: false,
      flicker: true,
      pulse: false,
    } satisfies ItemLive['run'];
    expect(drive({ lv: { run } }).media).toBe(true);
    expect(drive({ lv: { run: { ...run, running: false } } }).media).toBe(false);
    expect(drive({ lv: { run: { ...run, flicker: false } } }).media).toBe(false);
  });
});

describe('security looks', () => {
  it('come from the state of a security piece', () => {
    const d = drive({
      item: makeItem({ kind: 'sec_alarm_panel' }),
      def: def('Security'),
      st: makeHaState('alarm_control_panel.a', 'triggered'),
    });
    expect(d.sec).toEqual({ level: 1, rgb: [255, 59, 48], pulse: 4 });
  });

  it('are absent without a state', () => {
    expect(
      drive({ item: makeItem({ kind: 'sec_cam_dome' }), def: def('Security') }).sec,
    ).toBeUndefined();
  });

  it('are absent for a non security piece', () => {
    expect(
      drive({ item: makeItem({ kind: 'sec_cam_dome' }), st: makeHaState('camera.a', 'recording') })
        .sec,
    ).toBeUndefined();
  });
});

describe('robot vacuums', () => {
  const vacuum = makeItem({ kind: 'robot_vacuum' });

  it.each([
    ['docked', [80, 220, 120], 0.9, 0.5],
    ['cleaning', [90, 215, 255], 1, 0],
    ['returning', [90, 215, 255], 1, 1.2],
    ['paused', [255, 170, 60], 1, 0],
    ['error', [255, 59, 48], 1, 3],
  ])('light the rim for %s', (state, rgb, level, pulse) => {
    expect(drive({ item: vacuum, st: makeHaState('vacuum.a', state) }).sec).toEqual({
      rgb,
      level,
      pulse,
    });
  });

  it('maps the on state to cleaning', () => {
    expect(drive({ item: vacuum, st: makeHaState('vacuum.a', 'on') }).sec?.rgb).toEqual([
      90, 215, 255,
    ]);
  });

  it('show nothing without a state', () => {
    expect(drive({ item: vacuum }).sec).toBeUndefined();
  });

  it('do not take the dock for a robot', () => {
    expect(
      drive({
        item: makeItem({ kind: 'robot_vacuum_dock' }),
        st: makeHaState('vacuum.a', 'docked'),
      }).sec,
    ).toBeUndefined();
  });
});
