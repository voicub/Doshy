import { isRecord } from '@/core/utils/guards.utils';
import {
  energyStatIds,
  powerPairs,
  priceOfKind,
  signedPowerIds,
  sourcesOfKind,
  type EnergyPrefsModel,
  type EnergyPrice,
} from '@/features/lovelace/domain/lovelace-energy-prefs.utils';

// Which statistics (and power sensors) the energy statistics cards read: the ones a card names, the ones of the Energy dashboard preferences, or both (what a card names wins,
// group by group). Pure: states and preferences come in as plain values.

export const SOURCE_MODES = ['auto', 'energy_dashboard', 'manual'] as const;
export type SourceMode = (typeof SOURCE_MODES)[number];

export type StatsDevice = { id: string; name?: string };
export type StatsSources = {
  solar: string[];
  gridImport: string[];
  gridExport: string[];
  batteryOut: string[];
  batteryIn: string[];
  devices: StatsDevice[];
  importPrice?: EnergyPrice;
  exportPrice?: EnergyPrice;
};

export type SourcesConfig = {
  source?: SourceMode;
  solar_entities?: unknown;
  grid_import_entities?: unknown;
  grid_export_entities?: unknown;
  battery_out_entities?: unknown;
  battery_in_entities?: unknown;
  device_entities?: unknown;
};

/** Entity ids from a list of ids or `{ entity, name }` rows, duplicates dropped. */
export function refsOf(list: unknown): StatsDevice[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: StatsDevice[] = [];
  for (const row of list as unknown[]) {
    const id =
      typeof row === 'string'
        ? row
        : isRecord(row) && typeof row.entity === 'string'
          ? row.entity
          : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      ...(isRecord(row) && typeof row.name === 'string' && row.name ? { name: row.name } : {}),
    });
  }
  return out;
}

const ids = (list: unknown): string[] => refsOf(list).map((r) => r.id);
const unique = (list: string[]): string[] => [...new Set(list)];

/** The devices of the preferences without the ones another device already counts (nested meters would add up twice). */
function prefsDevices(model: EnergyPrefsModel): StatsDevice[] {
  const known = new Set(model.devices.map((d) => d.energy));
  return model.devices
    .filter((d) => !d.includedIn || !known.has(d.includedIn))
    .map((d) => ({ id: d.energy, ...(d.name ? { name: d.name } : {}) }));
}

/** The sources of a card: `manual` only what it names, `energy_dashboard` only the preferences, `auto` (default) the card's list where it has one, else the preferences. */
export function resolveSources(cfg: SourcesConfig, prefs: EnergyPrefsModel | null): StatsSources {
  const mode = cfg.source ?? 'auto';
  const own = mode !== 'energy_dashboard';
  const dash = mode !== 'manual' && prefs !== null;
  const pick = (manual: unknown, fromPrefs: () => string[]): string[] => {
    const m = own ? ids(manual) : [];
    return m.length ? unique(m) : dash ? unique(fromPrefs()) : [];
  };
  const ownDevices = own ? refsOf(cfg.device_entities) : [];
  return {
    solar: pick(cfg.solar_entities, () => (prefs ? energyStatIds(prefs, 'solar', 'from') : [])),
    gridImport: pick(cfg.grid_import_entities, () =>
      prefs ? energyStatIds(prefs, 'grid', 'from') : [],
    ),
    gridExport: pick(cfg.grid_export_entities, () =>
      prefs ? energyStatIds(prefs, 'grid', 'to') : [],
    ),
    batteryOut: pick(cfg.battery_out_entities, () =>
      prefs ? energyStatIds(prefs, 'battery', 'from') : [],
    ),
    batteryIn: pick(cfg.battery_in_entities, () =>
      prefs ? energyStatIds(prefs, 'battery', 'to') : [],
    ),
    devices: ownDevices.length ? ownDevices : dash && prefs ? prefsDevices(prefs) : [],
    importPrice: dash && prefs ? priceOfKind(prefs, 'grid', 'import') : undefined,
    exportPrice: dash && prefs ? priceOfKind(prefs, 'grid', 'export') : undefined,
  };
}

export const hasEnergy = (s: StatsSources): boolean =>
  s.solar.length +
    s.gridImport.length +
    s.gridExport.length +
    s.batteryOut.length +
    s.batteryIn.length +
    s.devices.length >
  0;

/** Every statistic id a card needs for a set of sources. */
export const allStatIds = (s: StatsSources): string[] =>
  unique([
    ...s.solar,
    ...s.gridImport,
    ...s.gridExport,
    ...s.batteryOut,
    ...s.batteryIn,
    ...s.devices.map((d) => d.id),
  ]);

// ---- live power -------------------------------------------------------------------------------------------------------------------

export type LiveConfig = {
  source?: SourceMode;
  live_solar?: string;
  live_grid?: string;
  live_grid_invert?: boolean;
  live_battery?: string;
  live_battery_invert?: boolean;
  live_devices?: unknown;
};

export type LiveReadings = {
  /** W, 0 or more */ solar: number;
  /** W, positive = importing, negative = exporting */ grid: number;
  /** W, positive = discharging, negative = charging */ battery: number;
  devices: { id: string; name?: string; value: number }[];
  /** the entities the reading depends on (for repainting) */ ids: string[];
};

type PowerRef = { id: string; invert: boolean };

/** The power entities of the preferences, as the cards use them. */
function prefsPower(model: EnergyPrefsModel) {
  const pairsOf = (kind: 'grid' | 'battery'): { plus: string[]; minus: string[] } => {
    const pairs = powerPairs(model, kind);
    return { plus: pairs.flatMap((p) => p.from ?? []), minus: pairs.flatMap((p) => p.to ?? []) };
  };
  return {
    solar: signedPowerIds(model, 'solar'),
    grid: signedPowerIds(model, 'grid'),
    battery: signedPowerIds(model, 'battery'),
    gridPairs: pairsOf('grid'),
    batteryPairs: pairsOf('battery'),
    devices: model.devices.flatMap((d) =>
      d.power ? [{ id: d.power, name: d.name ?? d.energy }] : [],
    ),
  };
}

/** The live readings: `read(id)` gives watts (or null when the sensor is gone). Null when no power entity is known at all. */
export function liveReadings(
  cfg: LiveConfig,
  prefs: EnergyPrefsModel | null,
  read: (id: string) => number | null,
  label: (id: string) => string,
): LiveReadings | null {
  const mode = cfg.source ?? 'auto';
  const own = mode !== 'energy_dashboard';
  const dash = mode !== 'manual' && prefs !== null ? prefsPower(prefs) : null;
  const sum = (refs: PowerRef[]): number | null => {
    let total = 0;
    let any = false;
    for (const r of refs) {
      const v = read(r.id);
      if (v === null) continue;
      any = true;
      total += r.invert ? -v : v;
    }
    return any ? total : null;
  };
  const ownRef = (id: string | undefined, invert?: boolean): PowerRef[] =>
    own && id ? [{ id, invert: !!invert }] : [];
  const solarRefs = ownRef(cfg.live_solar);
  const gridRefs = ownRef(cfg.live_grid, cfg.live_grid_invert);
  const batteryRefs = ownRef(cfg.live_battery, cfg.live_battery_invert);
  const solar = sum(solarRefs.length ? solarRefs : (dash?.solar ?? []));
  const grid = gridRefs.length
    ? sum(gridRefs)
    : dash
      ? combine(
          sum(dash.grid),
          sum(dash.gridPairs.plus.map((id) => ({ id, invert: false }))),
          sum(dash.gridPairs.minus.map((id) => ({ id, invert: false }))),
        )
      : null;
  const battery = batteryRefs.length
    ? sum(batteryRefs)
    : dash
      ? combine(
          sum(dash.battery),
          sum(dash.batteryPairs.plus.map((id) => ({ id, invert: false }))),
          sum(dash.batteryPairs.minus.map((id) => ({ id, invert: false }))),
        )
      : null;
  const ownDevices = own ? refsOf(cfg.live_devices) : [];
  const deviceRefs = ownDevices.length
    ? ownDevices.map((d) => ({ id: d.id, name: d.name ?? label(d.id) }))
    : (dash?.devices ?? []);
  const devices = deviceRefs.flatMap((d) => {
    const v = read(d.id);
    return v === null ? [] : [{ id: d.id, name: d.name, value: Math.max(0, v) }];
  });
  if (solar === null && grid === null && battery === null && !devices.length) return null;
  const idList = [...solarRefs, ...gridRefs, ...batteryRefs]
    .map((r) => r.id)
    .concat(
      dash
        ? [...dash.solar, ...dash.grid, ...dash.battery]
            .map((r) => r.id)
            .concat(
              dash.gridPairs.plus,
              dash.gridPairs.minus,
              dash.batteryPairs.plus,
              dash.batteryPairs.minus,
            )
        : [],
      deviceRefs.map((d) => d.id),
    );
  return {
    solar: Math.max(0, solar ?? 0),
    grid: grid ?? 0,
    battery: battery ?? 0,
    devices,
    ids: unique(idList),
  };
}

/** A signed reading plus the positive side of a pair minus the negative one; null when nothing reported. */
function combine(signed: number | null, plus: number | null, minus: number | null): number | null {
  if (signed === null && plus === null && minus === null) return null;
  return (signed ?? 0) + (plus ?? 0) - (minus ?? 0);
}

/** The live readings as inputs of the flow allocation (W): grid and battery split by sign. */
export function liveFlowInputs(r: LiveReadings): {
  solar: number;
  gridImport: number;
  gridExport: number;
  batteryOut: number;
  batteryIn: number;
} {
  return {
    solar: r.solar,
    gridImport: Math.max(0, r.grid),
    gridExport: Math.max(0, -r.grid),
    batteryOut: Math.max(0, r.battery),
    batteryIn: Math.max(0, -r.battery),
  };
}

/** Whether the preferences name a battery (so the cards can show its charge flows even when the sensors are all 0). */
export const prefsHaveBattery = (model: EnergyPrefsModel | null): boolean =>
  !!model && sourcesOfKind(model, 'battery').length > 0;
