import { getPath } from '@/features/lovelace/domain/lovelace-schema.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// The settings of doshy-energy-flow read from a card config into one typed object with every default and range applied, so the drawing code never checks types. Pure.

export const FLOW_LAYOUTS = ['diagram', 'sankey_live', 'orbit', 'compact'] as const;
export type FlowLayout = (typeof FLOW_LAYOUTS)[number];
export const FLOW_SOURCES = ['entities', 'energy_dashboard'] as const;
export type FlowSource = (typeof FLOW_SOURCES)[number];
export const FLOW_STATS = ['self_sufficiency', 'self_consumption', 'balance'] as const;
export type FlowStat = (typeof FLOW_STATS)[number];
export type EdgeValues = 'auto' | 'always' | 'never';
export type FlowUnit = 'auto' | 'W' | 'kW';

/** The single nodes a config can set up by hand. */
export const CONFIG_NODES = [
  'solar',
  'grid',
  'battery',
  'home',
  'ev',
  'heat_pump',
  'water_heater',
] as const;
export type ConfigNode = (typeof CONFIG_NODES)[number];

export const MAX_DEVICES = 8;

export type NodeConfig = {
  entity?: string;
  invert: boolean;
  /** grid: export power entity, battery: charge power entity (then `entity` is import / discharge only) */ second?: string;
  /** battery and EV: state of charge entity (percent) */ soc?: string;
  capacityKwh?: number;
};

export type DeviceConfig = {
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  invert: boolean;
};

export type FlowConfig = {
  source: FlowSource;
  layout: FlowLayout;
  nodes: Record<ConfigNode, NodeConfig>;
  devices: DeviceConfig[];
  consumersInHome: boolean;
  energyDevices: boolean;
  energyDevicesMax: number;
  unit: FlowUnit;
  decimals?: number;
  idleW: number;
  maxPower?: number;
  hideIdle: boolean;
  showStats: boolean;
  stats: FlowStat[];
  showLegend: boolean;
  edgeValues: EdgeValues;
  particles: boolean;
  density: number;
  particleSize: number;
  speed: number;
  maxParticles: number;
  curve: number;
};

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const pickOf = <T extends string>(v: unknown, all: readonly T[], d: T): T =>
  typeof v === 'string' && (all as readonly string[]).includes(v) ? (v as T) : d;
const range = (v: unknown, lo: number, hi: number, d: number): number => clamp(num(v) ?? d, lo, hi);

function nodeOf(cfg: unknown, key: ConfigNode): NodeConfig {
  const at = (sub: string) => getPath(cfg, `${key}.${sub}`);
  const second =
    key === 'grid' ? at('export_entity') : key === 'battery' ? at('charge_entity') : undefined;
  return {
    entity: str(at('entity')),
    invert: bool(at('invert'), false),
    second: str(second),
    soc: key === 'battery' || key === 'ev' ? str(at('soc_entity')) : undefined,
    capacityKwh: key === 'battery' ? num(at('capacity_kwh')) : undefined,
  };
}

function devicesOf(raw: unknown): DeviceConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_DEVICES).flatMap((row): DeviceConfig[] => {
    const entity = typeof row === 'string' ? str(row) : str(getPath(row, 'entity'));
    if (!entity) return [];
    return [
      {
        entity,
        name: str(getPath(row, 'name')),
        icon: str(getPath(row, 'icon')),
        color: str(getPath(row, 'color')),
        invert: bool(getPath(row, 'invert'), false),
      },
    ];
  });
}

/** True when the config names at least one entity for a node or a device. */
export const hasEntities = (c: FlowConfig): boolean =>
  c.devices.length > 0 || CONFIG_NODES.some((k) => c.nodes[k].entity || c.nodes[k].second);

export function parseFlowConfig(cfg: Record<string, unknown>): FlowConfig {
  const stats: FlowStat[] = Array.isArray(cfg.stats)
    ? cfg.stats.filter((s): s is FlowStat => (FLOW_STATS as readonly string[]).includes(String(s)))
    : ['self_sufficiency', 'balance'];
  const nodes = Object.fromEntries(CONFIG_NODES.map((k) => [k, nodeOf(cfg, k)])) as Record<
    ConfigNode,
    NodeConfig
  >;
  return {
    source: pickOf(cfg.source, FLOW_SOURCES, 'entities'),
    layout: pickOf(cfg.layout, FLOW_LAYOUTS, 'diagram'),
    nodes,
    devices: devicesOf(cfg.devices),
    consumersInHome: bool(cfg.consumers_in_home, true),
    energyDevices: bool(cfg.energy_devices, true),
    energyDevicesMax: Math.round(range(cfg.energy_devices_max, 0, MAX_DEVICES, 4)),
    unit: pickOf(cfg.unit, ['auto', 'W', 'kW'] as const, 'auto'),
    decimals:
      num(cfg.decimals) === undefined ? undefined : Math.round(range(cfg.decimals, 0, 4, 1)),
    idleW: range(cfg.idle_threshold, 0, 500, 10),
    maxPower: num(cfg.max_power) && num(cfg.max_power)! > 0 ? num(cfg.max_power) : undefined,
    hideIdle: bool(cfg.hide_idle, false),
    showStats: bool(cfg.show_stats, true),
    stats,
    showLegend: bool(cfg.show_legend, false),
    edgeValues: pickOf(cfg.show_edge_values, ['auto', 'always', 'never'] as const, 'auto'),
    particles: bool(cfg.particles, true),
    density: range(cfg.particle_density, 0.25, 3, 1),
    particleSize: range(cfg.particle_size, 0.5, 2.5, 1),
    speed: range(cfg.speed, 0.25, 3, 1),
    maxParticles: Math.round(range(cfg.max_particles, 0, 120, 60)),
    curve: range(cfg.curve, 0, 1, 0.5),
  };
}
