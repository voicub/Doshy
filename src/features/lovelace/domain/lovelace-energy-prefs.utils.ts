// Home Assistant's Energy dashboard preferences (`energy/get_prefs` over the websocket) read into a small typed model the energy cards share. Both shapes HA has shipped
// are understood: the older one (a grid source with `flow_from` / `flow_to` lists) and the current one (one flat grid object, `stat_rate`, `power_config`, batteries with
// totals or with per direction statistics). Pure: no DOM, no I/O. Never throws: anything unreadable is skipped.

export type EnergySourceKind = 'solar' | 'grid' | 'battery' | 'gas' | 'water' | 'home';

/** A price per unit: the entity that holds it, or a fixed number (the entity wins when both exist). */
export type EnergyPrice = { entity?: string; fixed?: number };

export type EnergyPrefsSource = {
  kind: EnergySourceKind;
  name?: string;
  /** cumulative statistic ids of what comes out of the source (solar production, grid import, battery discharge, gas, water); several for the legacy multi flow grid */ energyFrom: string[];
  /** cumulative statistic ids of what goes into it (grid export, battery charge, home consumption) */ energyTo: string[];
  /** the signed power entity, normalised by HA: solar positive = producing, grid positive = importing, battery positive = discharging */ power?: string;
  /** the power sensor reports the opposite sign (HA `stat_rate_inverted`): negate its value */ powerInvert?: boolean;
  /** two non negative power sensors: grid import and export, battery discharge and charge */ powerFrom?: string;
  powerTo?: string;
  /** battery: the state of charge entity (percent) */ socEntity?: string;
  /** battery: usable capacity in kWh, when known */ capacityKwh?: number;
  /** battery: sensor that reports the capacity */ capacityEntity?: string;
  importPrice?: EnergyPrice;
  exportPrice?: EnergyPrice;
  /** HA's own cost and compensation statistic ids */ costStat?: string;
  compensationStat?: string;
};

export type EnergyPrefsDevice = {
  /** the cumulative energy statistic id */ energy: string;
  name?: string;
  /** the device's power entity, when HA knows it */ power?: string;
  /** the device is already counted inside this other device statistic */ includedIn?: string;
};

export type EnergyPrefsModel = {
  sources: EnergyPrefsSource[];
  devices: EnergyPrefsDevice[];
};

export const EMPTY_ENERGY_PREFS: EnergyPrefsModel = { sources: [], devices: [] };

const KINDS: readonly EnergySourceKind[] = ['solar', 'grid', 'battery', 'gas', 'water', 'home'];

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const list = (...values: unknown[]): string[] => values.flatMap((v) => str(v) ?? []);

function priceOf(entity: unknown, fixed: unknown): EnergyPrice | undefined {
  const e = str(entity);
  const n = num(fixed);
  if (e === undefined && n === undefined) return undefined;
  return { ...(e !== undefined ? { entity: e } : {}), ...(n !== undefined ? { fixed: n } : {}) };
}

/** The first price a list of legacy flows gives (flows are rows of `{ stat_energy_*, stat_cost, entity_energy_price, number_energy_price }`). */
function firstFlowPrice(
  flows: Raw[],
  entityKey: string,
  fixedKey: string,
): EnergyPrice | undefined {
  for (const f of flows) {
    const p = priceOf(f[entityKey], f[fixedKey]);
    if (p) return p;
  }
  return undefined;
}

type Power = Pick<EnergyPrefsSource, 'power' | 'powerInvert' | 'powerFrom' | 'powerTo'>;

/** The power entities of a source: `stat_rate` (HA's normalised one) first, else what `power_config` names. */
function powerOf(raw: Raw): Power {
  const cfg = isRaw(raw.power_config) ? raw.power_config : {};
  const rate = str(raw.stat_rate);
  const out: Power = {};
  if (rate) out.power = rate;
  else if (str(cfg.stat_rate)) out.power = str(cfg.stat_rate);
  else if (str(cfg.stat_rate_inverted)) {
    out.power = str(cfg.stat_rate_inverted);
    out.powerInvert = true;
  }
  const from = str(cfg.stat_rate_from);
  const to = str(cfg.stat_rate_to);
  if (from) out.powerFrom = from;
  if (to) out.powerTo = to;
  return out;
}

function gridOf(
  raw: Raw,
): Pick<
  EnergyPrefsSource,
  'energyFrom' | 'energyTo' | 'importPrice' | 'exportPrice' | 'costStat' | 'compensationStat'
> {
  const from = (Array.isArray(raw.flow_from) ? raw.flow_from : []).filter(isRaw);
  const to = (Array.isArray(raw.flow_to) ? raw.flow_to : []).filter(isRaw);
  return {
    energyFrom: list(raw.stat_energy_from, ...from.map((f) => f.stat_energy_from)),
    energyTo: list(raw.stat_energy_to, ...to.map((f) => f.stat_energy_to)),
    importPrice:
      priceOf(raw.entity_energy_price, raw.number_energy_price) ??
      firstFlowPrice(from, 'entity_energy_price', 'number_energy_price'),
    exportPrice:
      priceOf(raw.entity_energy_price_export, raw.number_energy_price_export) ??
      firstFlowPrice(to, 'entity_energy_price', 'number_energy_price'),
    costStat: str(raw.stat_cost) ?? list(...from.map((f) => f.stat_cost))[0],
    compensationStat: str(raw.stat_compensation) ?? list(...to.map((f) => f.stat_compensation))[0],
  };
}

function batteryOf(raw: Raw): Pick<EnergyPrefsSource, 'energyFrom' | 'energyTo'> {
  // per direction batteries: what leaves the battery goes to the home or the grid, what enters comes from the grid or the sun
  const directional = list(raw.stat_energy_to_home, raw.stat_energy_to_grid);
  const charging = list(raw.stat_energy_from_grid, raw.stat_energy_from_solar);
  return {
    energyFrom: list(raw.stat_energy_from).concat(directional),
    energyTo: list(raw.stat_energy_to).concat(charging),
  };
}

function sourceOf(raw: unknown): EnergyPrefsSource | null {
  if (!isRaw(raw)) return null;
  const kind = KINDS.find((k) => k === raw.type);
  if (!kind) return null;
  const base: EnergyPrefsSource = {
    kind,
    name: str(raw.name),
    energyFrom: list(raw.stat_energy_from),
    energyTo: list(raw.stat_energy_to),
    ...powerOf(raw),
  };
  if (kind === 'grid') return { ...base, ...gridOf(raw) };
  if (kind === 'battery') {
    return {
      ...base,
      ...batteryOf(raw),
      socEntity: str(raw.stat_soc),
      capacityKwh: num(raw.capacity),
      capacityEntity: str(raw.entity_capacity),
    };
  }
  if (kind === 'gas' || kind === 'water') {
    return {
      ...base,
      costStat: str(raw.stat_cost),
      importPrice: priceOf(raw.entity_energy_price, raw.number_energy_price),
    };
  }
  // home keeps its consumption in `stat_energy_to`, solar its production in `stat_energy_from`
  return base;
}

function deviceOf(raw: unknown): EnergyPrefsDevice | null {
  if (!isRaw(raw)) return null;
  const energy = str(raw.stat_consumption);
  if (!energy) return null;
  return {
    energy,
    name: str(raw.name),
    power: str(raw.stat_rate),
    includedIn: str(raw.included_in_stat),
  };
}

/** Reads an `energy/get_prefs` answer. Anything that is not the expected shape gives an empty model. */
export function parseEnergyPrefs(answer: unknown): EnergyPrefsModel {
  if (!isRaw(answer)) return EMPTY_ENERGY_PREFS;
  const sources = (Array.isArray(answer.energy_sources) ? answer.energy_sources : []).flatMap(
    (s) => sourceOf(s) ?? [],
  );
  const devices = (
    Array.isArray(answer.device_consumption) ? answer.device_consumption : []
  ).flatMap((d) => deviceOf(d) ?? []);
  return { sources, devices };
}

export const sourcesOfKind = (
  model: EnergyPrefsModel,
  kind: EnergySourceKind,
): EnergyPrefsSource[] => model.sources.filter((s) => s.kind === kind);

export type EnergyDirection = 'from' | 'to';

/** Every cumulative statistic id of a kind and direction (from: production, import, discharge; to: export, charge, home use). */
export const energyStatIds = (
  model: EnergyPrefsModel,
  kind: EnergySourceKind,
  direction: EnergyDirection,
): string[] =>
  sourcesOfKind(model, kind).flatMap((s) => (direction === 'from' ? s.energyFrom : s.energyTo));

/** The signed power entities of a kind, as `{ id, invert }`, for summing live power (a source with only a from/to pair is not here: see `powerPairs`). */
export const signedPowerIds = (
  model: EnergyPrefsModel,
  kind: EnergySourceKind,
): { id: string; invert: boolean }[] =>
  sourcesOfKind(model, kind).flatMap((s) =>
    s.power ? [{ id: s.power, invert: !!s.powerInvert }] : [],
  );

/** Sources that report two non negative sensors (import and export, discharge and charge) instead of one signed one. */
export const powerPairs = (
  model: EnergyPrefsModel,
  kind: EnergySourceKind,
): { from?: string; to?: string }[] =>
  sourcesOfKind(model, kind).flatMap((s) =>
    !s.power && (s.powerFrom || s.powerTo) ? [{ from: s.powerFrom, to: s.powerTo }] : [],
  );

/** The first price of the import or export side of the grid (or of gas and water: import), if any. */
export function priceOfKind(
  model: EnergyPrefsModel,
  kind: EnergySourceKind,
  side: 'import' | 'export' = 'import',
): EnergyPrice | undefined {
  for (const s of sourcesOfKind(model, kind)) {
    const p = side === 'import' ? s.importPrice : s.exportPrice;
    if (p) return p;
  }
  return undefined;
}

/** The price per unit right now: the entity state when it is a number, else the fixed number, else null. */
export function resolvePrice(
  price: EnergyPrice | undefined,
  stateOf: (id: string) => string | undefined,
): number | null {
  if (!price) return null;
  if (price.entity) {
    const raw = stateOf(price.entity);
    const v = raw === undefined || raw.trim() === '' ? NaN : Number(raw);
    if (Number.isFinite(v)) return v;
  }
  return price.fixed ?? null;
}
