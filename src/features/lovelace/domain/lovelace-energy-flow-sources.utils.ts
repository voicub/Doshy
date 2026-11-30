import {
  CONFIG_NODES,
  type ConfigNode,
  type FlowConfig,
  type NodeConfig,
} from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  readPower,
  type PowerSource,
} from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';
import {
  energyStatIds,
  powerPairs,
  signedPowerIds,
  sourcesOfKind,
  type EnergyPrefsModel,
} from '@/features/lovelace/domain/lovelace-energy-prefs.utils';

// Which nodes the energy flow card draws and where each one's power comes from: the entities the config names, and, with `source: energy_dashboard`, what the Home Assistant
// Energy dashboard preferences know (the config always wins for a node it sets up). Pure.

export type FlowNodeKind =
  'solar' | 'grid' | 'battery' | 'home' | 'ev' | 'heat_pump' | 'water_heater' | 'device';

export type FlowNodeInput = {
  /** unique: the kind, or `device1`... for devices */ key: string;
  kind: FlowNodeKind;
  source: PowerSource;
  /** the entity that stands for the node (taps, rules, names) */ entity?: string;
  name?: string;
  icon?: string;
  /** a colour the device row sets */ color?: string;
  /** state of charge entity (percent) */ soc?: string;
  capacityKwh?: number;
  /** filled from the Energy dashboard */ fromDashboard: boolean;
};

const CONSUMER_KINDS: readonly FlowNodeKind[] = ['ev', 'heat_pump', 'water_heater', 'device'];
export const isConsumer = (k: FlowNodeKind): boolean => CONSUMER_KINDS.includes(k);

/** The power source a hand configured node describes. */
function configSource(kind: ConfigNode, n: NodeConfig): PowerSource {
  if (n.second && (kind === 'grid' || kind === 'battery'))
    return { refs: [], from: n.entity, to: n.second, invert: n.invert };
  return { refs: n.entity ? [{ entity: n.entity }] : [], invert: n.invert };
}

const hasConfigured = (n: NodeConfig): boolean => !!(n.entity || n.second);

function dashboardNode(
  kind: 'solar' | 'grid' | 'battery' | 'home',
  prefs: EnergyPrefsModel,
): FlowNodeInput | null {
  const sources = sourcesOfKind(prefs, kind);
  if (!sources.length) return null;
  const refs = signedPowerIds(prefs, kind);
  const [pair] = powerPairs(prefs, kind);
  const source: PowerSource = {
    refs: refs.map((r) => ({ entity: r.id, invert: r.invert })),
    from: refs.length ? undefined : pair?.from,
    to: refs.length ? undefined : pair?.to,
    stats: energyStatIds(prefs, kind, kind === 'home' ? 'to' : 'from'),
    statsTo: kind === 'grid' || kind === 'battery' ? energyStatIds(prefs, kind, 'to') : undefined,
  };
  const first = sources[0];
  return {
    key: kind,
    kind,
    source,
    entity: refs[0]?.id ?? pair?.from ?? pair?.to,
    name: first.name,
    soc: kind === 'battery' ? sources.find((s) => s.socEntity)?.socEntity : undefined,
    capacityKwh: kind === 'battery' ? first.capacityKwh : undefined,
    fromDashboard: true,
  };
}

/** The nodes to draw, in a stable order: solar, grid, battery, home, then EV, heat pump, water heater and the devices. */
export function buildNodes(cfg: FlowConfig, prefs: EnergyPrefsModel | null): FlowNodeInput[] {
  const out: FlowNodeInput[] = [];
  const dash = cfg.source === 'energy_dashboard' ? prefs : null;
  for (const kind of CONFIG_NODES) {
    const n = cfg.nodes[kind];
    if (hasConfigured(n)) {
      out.push({
        key: kind,
        kind,
        source: configSource(kind, n),
        entity: n.entity ?? n.second,
        soc: n.soc,
        capacityKwh: n.capacityKwh,
        fromDashboard: false,
      });
    } else if (
      dash &&
      (kind === 'solar' || kind === 'grid' || kind === 'battery' || kind === 'home')
    ) {
      const d = dashboardNode(kind, dash);
      if (d) out.push(d);
    }
  }
  const order = (k: FlowNodeKind): number =>
    ['solar', 'grid', 'battery', 'home', 'ev', 'heat_pump', 'water_heater'].indexOf(k);
  out.sort((a, b) => order(a.kind) - order(b.kind));
  cfg.devices.forEach((d, i) => {
    out.push({
      key: `device${i + 1}`,
      kind: 'device',
      source: { refs: [{ entity: d.entity, invert: d.invert }], invert: false },
      entity: d.entity,
      name: d.name,
      icon: d.icon,
      color: d.color,
      fromDashboard: false,
    });
  });
  if (dash && cfg.devices.length === 0 && cfg.energyDevices) {
    const usable = dash.devices
      .filter((d) => !d.includedIn && (d.power || d.energy))
      .slice(0, cfg.energyDevicesMax);
    usable.forEach((d, i) => {
      out.push({
        key: `device${i + 1}`,
        kind: 'device',
        source: {
          refs: d.power ? [{ entity: d.power }] : [],
          stats: d.energy ? [d.energy] : undefined,
        },
        entity: d.power,
        name: d.name,
        fromDashboard: true,
      });
    });
  }
  return out;
}

/** Every entity id the nodes read, for the card to watch. */
export function nodeEntityIds(nodes: readonly FlowNodeInput[]): string[] {
  const ids = new Set<string>();
  for (const n of nodes) {
    for (const r of n.source.refs) ids.add(r.entity);
    if (n.source.from) ids.add(n.source.from);
    if (n.source.to) ids.add(n.source.to);
    if (n.soc) ids.add(n.soc);
    if (n.entity) ids.add(n.entity);
  }
  return [...ids];
}

/** The statistic ids that must be asked for because no entity of the node reads right now. */
export function statIdsNeeded(
  nodes: readonly FlowNodeInput[],
  getWatts: (id: string) => number | null,
): string[] {
  const ids = new Set<string>();
  for (const n of nodes) {
    const { stats, statsTo, ...direct } = n.source;
    if ((!stats?.length && !statsTo?.length) || readPower(direct, getWatts) !== null) continue;
    for (const id of [...(stats ?? []), ...(statsTo ?? [])]) ids.add(id);
  }
  return [...ids];
}

/** A node's measured power in watts (null: unreadable). */
export const nodePower = (
  n: FlowNodeInput,
  getWatts: (id: string) => number | null,
  statWatts: (ids: readonly string[]) => number | null,
): number | null => readPower(n.source, getWatts, statWatts);
