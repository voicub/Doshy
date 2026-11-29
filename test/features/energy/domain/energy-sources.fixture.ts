import type { EnergyGuess } from '@/features/energy/domain/energy-prefs.utils';
import type { EnergySources } from '@/features/energy/domain/energy.utils';

/** Sources with everything picked (the sensors of a home with panels, a meter, a battery and a wallbox). */
export const makeEnergySources = (overrides: Partial<EnergySources> = {}): EnergySources => ({
  currency: 'EUR',
  solar: 'sensor.solar_power',
  grid: 'sensor.grid_power',
  battery: 'sensor.battery_power',
  batterySoc: 'sensor.battery_soc',
  ev: 'sensor.wallbox_power',
  solarKwh: 'sensor.solar_kwh',
  importKwh: 'sensor.import_kwh',
  exportKwh: 'sensor.export_kwh',
  fixedPrice: 0.3,
  ...overrides,
});

export const makeEnergyGuess = (overrides: EnergyGuess = {}): EnergyGuess => ({
  grid: 'sensor.grid_w',
  importKwh: 'sensor.grid_in',
  fixedPrice: 0.27,
  ...overrides,
});
