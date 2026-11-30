// Where the energy of a period (or the power of this moment) went: how solar, battery and grid covered the home, what charged the battery, what was exported. The inputs are
// the measured totals (kWh, or W for live power); the result conserves them as far as the measurements allow. Pure.
//
// Home use = grid import + solar + battery discharge - export - battery charge. What the grid delivered can only go to the home or the battery, so it goes to the home first
// (it is measured, not guessed); solar then covers the rest of the home, then charges the battery, then is exported; the battery covers what is still missing, then exports.
// Measurements that do not add up (an export bigger than the solar that could explain it) are kept as measured where possible and never create energy.

export type FlowInputs = {
  solar: number;
  gridImport: number;
  gridExport: number;
  batteryOut: number;
  batteryIn: number;
};

export type Flows = {
  /** what the home used, from every source */ home: number;
  solarToHome: number;
  solarToBattery: number;
  solarToGrid: number;
  batteryToHome: number;
  batteryToGrid: number;
  gridToHome: number;
  gridToBattery: number;
};

export const ZERO_FLOWS: Flows = {
  home: 0,
  solarToHome: 0,
  solarToBattery: 0,
  solarToGrid: 0,
  batteryToHome: 0,
  batteryToGrid: 0,
  gridToHome: 0,
  gridToBattery: 0,
};

const pos = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0);

export function allocateFlows(input: FlowInputs): Flows {
  const solar = pos(input.solar);
  const imp = pos(input.gridImport);
  const exp = pos(input.gridExport);
  const out = pos(input.batteryOut);
  const inn = pos(input.batteryIn);
  const home = pos(imp + solar + out - exp - inn);

  const gridToHome = Math.min(imp, home);
  const need = home - gridToHome;
  const solarToHome = Math.min(solar, need);
  const batteryToHome = Math.min(out, need - solarToHome);

  const solarLeft = solar - solarToHome;
  const solarToBattery = Math.min(solarLeft, inn);
  const solarToGrid = Math.min(solarLeft - solarToBattery, exp);
  const batteryToGrid = Math.min(out - batteryToHome, exp - solarToGrid);
  const gridToBattery = Math.min(imp - gridToHome, inn - solarToBattery);

  return {
    home,
    solarToHome,
    solarToBattery,
    solarToGrid,
    batteryToHome,
    batteryToGrid,
    gridToHome,
    gridToBattery,
  };
}

/** The flows of several buckets added up (each bucket allocated on its own, so an hour of solar surplus is not hidden by an evening of import). */
export function sumFlows(list: readonly Flows[]): Flows {
  const out: Flows = { ...ZERO_FLOWS };
  for (const f of list) for (const k of Object.keys(out) as (keyof Flows)[]) out[k] += f[k];
  return out;
}

/** The share of the home's use that did not come from the grid (solar and battery), 0..1, or null when the home used nothing. */
export const selfSufficiency = (f: Flows): number | null =>
  f.home > 0 ? (f.solarToHome + f.batteryToHome) / f.home : null;

/** The share of the solar production used on site (by the home or by charging the battery), 0..1, or null when there was no solar. */
export function selfConsumption(f: Flows): number | null {
  const solar = f.solarToHome + f.solarToBattery + f.solarToGrid;
  return solar > 0 ? (f.solarToHome + f.solarToBattery) / solar : null;
}

export const solarOf = (f: Flows): number => f.solarToHome + f.solarToBattery + f.solarToGrid;
export const gridImportOf = (f: Flows): number => f.gridToHome + f.gridToBattery;
export const gridExportOf = (f: Flows): number => f.solarToGrid + f.batteryToGrid;
export const batteryOutOf = (f: Flows): number => f.batteryToHome + f.batteryToGrid;
export const batteryInOf = (f: Flows): number => f.solarToBattery + f.gridToBattery;

export type DeviceShare = { id: string; name: string; value: number };
export type DeviceSplit = { devices: DeviceShare[]; other: number };

/**
 * Devices against the home: devices measured above the home's use (nested meters that count twice) are scaled down to fit it; devices below `minShare` of the home, and
 * everything beyond the `max` biggest, join the `other` bucket together with the use nobody measured. Biggest first. Devices with nothing are dropped.
 */
export function splitDevices(
  devices: readonly DeviceShare[],
  home: number,
  opts: { max?: number; minShare?: number } = {},
): DeviceSplit {
  const live = devices.filter((d) => Number.isFinite(d.value) && d.value > 0);
  const total = live.reduce((s, d) => s + d.value, 0);
  const scale = total > home && total > 0 ? home / total : 1;
  const sorted = live
    .map((d) => ({ ...d, value: d.value * scale }))
    .sort((a, b) => b.value - a.value);
  const max = opts.max ?? Infinity;
  const floor = (opts.minShare ?? 0) * home;
  const kept = sorted.filter((d, i) => i < max && d.value >= floor);
  const keptTotal = kept.reduce((s, d) => s + d.value, 0);
  return { devices: kept, other: Math.max(0, home - keptTotal) };
}
