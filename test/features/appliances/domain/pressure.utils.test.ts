import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  dialFraction,
  entityHpa,
  isPressureEntity,
  pressureReading,
  pressureSensors,
  seaLevelFromStation,
  type PressureEntity,
} from '@/features/appliances/domain/pressure.utils';

const st = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
): PressureEntity => ({ entity_id, state, attributes });
const near = (a: number, b: number, eps = 0.01) =>
  assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const states = (...list: PressureEntity[]): Record<string, PressureEntity> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

// ---- detection --------------------------------------------------------------------------------------------------------------------------------

test('a sensor with the atmospheric_pressure class is a barometer in any unit', () => {
  for (const [value, unit, hpa] of [
    ['1013.2', 'hPa', 1013.2],
    ['29.92', 'inHg', 1013.2],
    ['101.3', 'kPa', 1013],
    ['760', 'mmHg', 1013.25],
    ['101325', 'Pa', 1013.25],
  ] as const) {
    const s = st('sensor.balcony_pressure', value, {
      device_class: 'atmospheric_pressure',
      unit_of_measurement: unit,
    });
    assert.ok(isPressureEntity(s), unit);
    near(entityHpa(s) ?? NaN, hpa, 0.1);
  }
});

test('a station at altitude may read far below sea level when Home Assistant calls it atmospheric', () => {
  assert.ok(
    isPressureEntity(
      st('sensor.cabin', '840', {
        device_class: 'atmospheric_pressure',
        unit_of_measurement: 'hPa',
      }),
    ),
  );
  assert.ok(!isPressureEntity(st('sensor.pressure_hut', '840', { unit_of_measurement: 'hPa' }))); // by name alone only the sea-level range counts
});

test('old sensors are found by name and unit', () => {
  assert.ok(
    isPressureEntity(st('sensor.esp_bme280_pressure', '1009', { unit_of_measurement: 'hPa' })),
  );
  assert.ok(isPressureEntity(st('sensor.barometer', '29.8', { unit_of_measurement: 'inHg' })));
  assert.ok(
    isPressureEntity(
      st('sensor.attic', '1012', { unit_of_measurement: 'mbar', friendly_name: 'Attic baro' }),
    ),
  );
  assert.ok(
    isPressureEntity(
      st('sensor.esp_pressure', '1009', { device_class: 'pressure', unit_of_measurement: 'hPa' }),
    ),
  ); // ESPHome's BME280
});

test('gas, water and tyre pressure are not the weather', () => {
  assert.ok(
    !isPressureEntity(
      st('sensor.boiler_pressure', '1.4', { device_class: 'pressure', unit_of_measurement: 'bar' }),
    ),
  );
  assert.ok(
    !isPressureEntity(
      st('sensor.car_tire_pressure', '230', {
        device_class: 'pressure',
        unit_of_measurement: 'kPa',
      }),
    ),
  );
  assert.ok(
    !isPressureEntity(
      st('sensor.water_pressure', '1010', { device_class: 'pressure', unit_of_measurement: 'hPa' }),
    ),
  );
  assert.ok(
    !isPressureEntity(st('sensor.gas_line_pressure', '1010', { unit_of_measurement: 'hPa' })),
  );
  assert.ok(!isPressureEntity(st('sensor.pump_pressure', '2.1', { unit_of_measurement: 'psi' })));
  assert.ok(!isPressureEntity(st('sensor.blood_pressure', '120', { unit_of_measurement: 'mmHg' })));
  assert.ok(
    !isPressureEntity(
      st('sensor.pipe_pressure', '300', { device_class: 'pressure', unit_of_measurement: 'kPa' }),
    ),
  ); // kPa, but 3000 hPa is no sky
});

test('a name or a unit alone is not enough', () => {
  assert.ok(
    !isPressureEntity(st('sensor.kitchen_temperature', '1013', { unit_of_measurement: 'hPa' })),
  );
  assert.ok(!isPressureEntity(st('sensor.pressure_setting', '1013', { unit_of_measurement: 'W' })));
  assert.ok(!isPressureEntity(st('sensor.pressure_label', '1013')));
  assert.ok(!isPressureEntity(st('light.pressure_lamp', 'on')));
  assert.ok(!isPressureEntity(st('binary_sensor.low_pressure', 'on', { device_class: 'problem' })));
});

test('an unavailable barometer is still a barometer but gives no reading', () => {
  const s = st('sensor.balcony_pressure', 'unavailable', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  assert.ok(isPressureEntity(s));
  assert.equal(entityHpa(s), undefined);
  assert.equal(pressureReading(states(s)), null);
  assert.equal(
    pressureReading(
      states(
        st('sensor.balcony_pressure', 'unknown', {
          device_class: 'atmospheric_pressure',
          unit_of_measurement: 'hPa',
        }),
      ),
    ),
    null,
  );
});

test('garbage and implausible readings are ignored', () => {
  for (const v of ['abc', '', '1e9', '0', '-5', 'NaN', '5000']) {
    assert.equal(
      entityHpa(
        st('sensor.baro', v, { device_class: 'atmospheric_pressure', unit_of_measurement: 'hPa' }),
      ),
      undefined,
      v,
    );
  }
  assert.equal(
    entityHpa(
      st('sensor.baro', '1013', {
        device_class: 'atmospheric_pressure',
        unit_of_measurement: '°C',
      }),
    ),
    undefined,
  );
  assert.ok(!isPressureEntity(st('sensor.esp_pressure', '55', { unit_of_measurement: 'hPa' }))); // a number that is no pressure: not a barometer, whatever it is called
  assert.equal(
    pressureSensors(states(st('sensor.baro', '1e9', { unit_of_measurement: 'hPa' }))).length,
    0,
  );
});

test("a weather entity's pressure counts in its own unit", () => {
  assert.equal(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 1021, pressure_unit: 'hPa' })))
      ?.hpa,
    1021,
  );
  const inHg = pressureReading(
    states(st('weather.home', 'sunny', { pressure: 29.92, pressure_unit: 'inHg' })),
  );
  near(inHg?.hpa ?? NaN, 1013.2, 0.1);
  assert.equal(inHg?.unit, 'inHg');
  near(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 760, pressure_unit: 'mmHg' })))
      ?.hpa ?? NaN,
    1013.25,
    0.01,
  );
  assert.equal(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 101.3, pressure_unit: 'kPa' })))
      ?.unit,
    'kPa',
  );
});

test('a weather entity without a unit is read by its size', () => {
  assert.equal(pressureReading(states(st('weather.home', 'sunny', { pressure: 1005 })))?.hpa, 1005);
  assert.equal(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 29.9 })))?.unit,
    'inHg',
  );
  assert.equal(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 760 })))?.unit,
    'mmHg',
  );
});

test('a weather entity with nothing usable gives no reading', () => {
  assert.equal(pressureReading(states(st('weather.home', 'sunny', {}))), null);
  assert.equal(pressureReading(states(st('weather.home', 'sunny', { pressure: 5 }))), null);
  assert.equal(
    pressureReading(states(st('weather.home', 'sunny', { pressure: 1013, pressure_unit: 'm/s' }))),
    null,
  );
  assert.equal(pressureReading(states(st('weather.home', 'sunny', { pressure: 99999 }))), null);
});

test('the sea-level sensor wins over the station sensor, and a chosen entity wins over both', () => {
  const station = st('sensor.balcony_pressure', '955', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
    friendly_name: 'Absolute pressure',
  });
  const sea = st('sensor.gw1100_relative_pressure', '1016', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  const weather = st('weather.home', 'sunny', { pressure: 1020, pressure_unit: 'hPa' });
  const all = states(station, sea, weather);
  assert.equal(pressureReading(all)?.entity, 'sensor.gw1100_relative_pressure');
  assert.equal(pressureReading(all, { entity: 'weather.home' })?.entity, 'weather.home');
  assert.equal(pressureReading(all, { entity: 'sensor.balcony_pressure' })?.level, 'station');
  assert.equal(pressureReading(states(station, weather))?.entity, 'weather.home'); // sea-level beats an uncorrected station
  assert.equal(pressureReading(states(station))?.entity, 'sensor.balcony_pressure');
});

test('a chosen entity that has no reading hands over to the automatic choice', () => {
  const sea = st('sensor.slp', '1016', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  const dead = st('sensor.balcony_pressure', 'unavailable', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  assert.equal(
    pressureReading(states(sea, dead), { entity: 'sensor.balcony_pressure' })?.entity,
    'sensor.slp',
  );
  assert.equal(pressureReading(states(sea), { entity: 'sensor.gone' })?.entity, 'sensor.slp');
});

test('a hand-picked sensor needs no clever name', () => {
  const odd = st('sensor.xiaomi_lumi_1', '1004', { unit_of_measurement: 'hPa' });
  assert.equal(pressureReading(states(odd)), null);
  assert.equal(pressureReading(states(odd), { entity: 'sensor.xiaomi_lumi_1' })?.hpa, 1004);
});

test('sea-level and station names tell the level apart', () => {
  const level = (id: string) =>
    pressureSensors(
      states(st(id, '1013', { unit_of_measurement: 'hPa', device_class: 'atmospheric_pressure' })),
    )[0].level;
  assert.equal(level('sensor.sea_level_pressure'), 'sea');
  assert.equal(level('sensor.home_slp'), 'sea');
  assert.equal(level('sensor.gw1000a_relative_pressure'), 'sea');
  assert.equal(level('sensor.station_pressure'), 'station');
  assert.equal(level('sensor.gw1000a_absolute_pressure'), 'station');
  assert.equal(level('sensor.balcony_pressure'), 'unknown');
  assert.equal(level('sensor.absolutely_pressure_x'), 'unknown'); // "absolutely" is not "absolute"
});

test('a station reading is corrected to sea level only when asked, and never when it says it is at sea level', () => {
  const station = st('sensor.balcony_pressure', '899', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  const raw = pressureReading(states(station), { elevationM: 1000 });
  assert.equal(raw?.hpa, 899);
  assert.equal(raw?.corrected, false);
  const fixed = pressureReading(states(station), { elevationM: 1000, correct: true });
  assert.equal(fixed?.corrected, true);
  assert.equal(fixed?.rawHpa, 899);
  assert.ok((fixed?.hpa ?? 0) > 1010 && (fixed?.hpa ?? 0) < 1015);
  assert.equal(pressureReading(states(station), { correct: true })?.corrected, false); // no altitude, nothing to correct with
  const sea = st('sensor.sea_level_pressure', '1013', {
    device_class: 'atmospheric_pressure',
    unit_of_measurement: 'hPa',
  });
  assert.equal(pressureReading(states(sea), { elevationM: 1000, correct: true })?.hpa, 1013);
});

// ---- sea level ---------------------------------------------------------------------------------------------------------------------------------

test('the International Standard Atmosphere is reduced back to 1013.25 hPa', () => {
  near(seaLevelFromStation(898.76, 1000, 8.5), 1013.25, 0.2); // ISA: 898.76 hPa at 1000 m where the air is 8.5 C
  near(seaLevelFromStation(898.76, 1000), 1013.25, 0.2); // standard temperature is the default
  near(seaLevelFromStation(795.01, 2000), 1013.25, 0.3);
});

test('at sea level, with no altitude, or with nonsense, the reading is unchanged', () => {
  assert.equal(seaLevelFromStation(1013.25, 0), 1013.25);
  assert.equal(seaLevelFromStation(1000, Number.NaN), 1000);
  assert.equal(seaLevelFromStation(Number.NaN, 100).toString(), 'NaN');
});

test('a station below sea level reads higher than the sea-level value', () => {
  assert.ok(seaLevelFromStation(1020, -50) < 1020);
});

// ---- the wall barometer's dial -----------------------------------------------------------------------------------------------------------------

test('the needle spans 960 to 1060 hPa and stops at the ends', () => {
  assert.equal(dialFraction(960), 0);
  assert.equal(dialFraction(1060), 1);
  assert.equal(dialFraction(1010), 0.5);
  assert.equal(dialFraction(900), 0);
  assert.equal(dialFraction(1200), 1);
});
