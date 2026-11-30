import {
  resolveBalance,
  batteryState,
  gridState,
  type Balance,
  type Flow,
} from '@/features/lovelace/domain/lovelace-energy-flow-balance.utils';
import type { FlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  flowLevel,
  referencePower,
} from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';
import { settle } from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';
import {
  isConsumer,
  nodePower,
  type FlowNodeInput,
  type FlowNodeKind,
} from '@/features/lovelace/domain/lovelace-energy-flow-sources.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// Everything the energy flow card draws, worked out from the config, the nodes and the readings: one list of nodes with their power in the family's sign convention, the
// flows between them, and how fast each one moves. The layouts only place and paint this. Pure.

export type NodeState = 'import' | 'export' | 'charging' | 'discharging' | 'idle' | 'active';

export type SceneNode = {
  key: string;
  kind: FlowNodeKind;
  input?: FlowNodeInput;
  /** power in watts: solar, home and consumers positive, grid positive = import, battery positive = discharge */ w: number;
  absW: number;
  state: NodeState;
  derived: boolean;
  /** the node has no reading at all and counts as zero */ guessed: boolean;
  /** percent, battery and EV */ soc: number | null;
  /** 0 idle .. FLOW_STEPS */ level: number;
};

export type Scene = {
  nodes: SceneNode[];
  balance: Balance;
  /** the flows of the diagram: every real flow, plus the node to home lines even when idle */ flows: Flow[];
  /** the net flows through the home, one per node: what the orbit and compact layouts draw */ hub: Flow[];
  reference: number;
  /** total power through the home, for speeds */ homeLevel: number;
  empty: boolean;
};

export type SceneEnv = {
  getWatts: (id: string) => number | null;
  statWatts: (ids: readonly string[]) => number | null;
  getNumber: (id: string) => number | null;
};

const kindState = (kind: FlowNodeKind, w: number): NodeState => {
  if (kind === 'grid') return gridState(w) === 'balanced' ? 'idle' : (gridState(w) as NodeState);
  if (kind === 'battery') return batteryState(w);
  return w > 0 ? 'active' : 'idle';
};

export function buildScene(
  cfg: FlowConfig,
  inputs: readonly FlowNodeInput[],
  env: SceneEnv,
): Scene {
  const by = (kind: FlowNodeKind) => inputs.find((n) => n.kind === kind);
  const powerOf = (n: FlowNodeInput | undefined): number | null | undefined =>
    n ? nodePower(n, env.getWatts, env.statWatts) : undefined;
  const consumerInputs = inputs.filter((n) => isConsumer(n.kind));
  const balance = resolveBalance({
    solar: powerOf(by('solar')),
    grid: powerOf(by('grid')),
    battery: powerOf(by('battery')),
    home: powerOf(by('home')),
    consumers: consumerInputs.map((n) => ({ id: n.key, w: powerOf(n) })),
    consumersInHome: cfg.consumersInHome,
    idleW: cfg.idleW,
  });
  const readings = [
    balance.solar?.w ?? 0,
    balance.grid?.w ?? 0,
    balance.battery?.w ?? 0,
    balance.home.w,
    ...balance.consumers.map((c) => c.w),
  ];
  const reference = referencePower(cfg.maxPower, readings);
  const level = (w: number) => flowLevel(w, reference, cfg.idleW);

  const nodes: SceneNode[] = [];
  const add = (
    key: string,
    kind: FlowNodeKind,
    w: number,
    derived: boolean,
    input?: FlowNodeInput,
    guessed = false,
  ) => {
    const soc = input?.soc ? env.getNumber(input.soc) : null;
    nodes.push({
      key,
      kind,
      input,
      w,
      absW: Math.abs(w),
      state: kindState(kind, w),
      derived,
      guessed,
      soc: soc === null ? null : clamp(soc, 0, 100),
      level: level(w),
    });
  };
  if (balance.solar)
    add(
      'solar',
      'solar',
      balance.solar.w,
      balance.solar.derived,
      by('solar'),
      balance.solar.guessed,
    );
  if (balance.grid && (by('grid') || balance.grid.w !== 0))
    add('grid', 'grid', balance.grid.w, balance.grid.derived, by('grid'), balance.grid.guessed);
  if (balance.battery)
    add(
      'battery',
      'battery',
      balance.battery.w,
      balance.battery.derived,
      by('battery'),
      balance.battery.guessed,
    );
  add('home', 'home', balance.home.w, balance.home.derived, by('home'), balance.home.guessed);
  consumerInputs.forEach((n, i) => {
    const w = settle(balance.consumers[i]?.w ?? 0, cfg.idleW);
    if (cfg.hideIdle && w === 0) return;
    add(n.key, n.kind, w, false, n, powerOf(n) === null);
  });

  const present = new Set(nodes.map((n) => n.key));
  const flows = balance.flows.filter(
    (f) =>
      present.has(f.from) && present.has(f.to) && (f.w > 0 || f.to === 'home' || f.from === 'home'),
  );
  const net = (key: 'solar' | 'grid' | 'battery'): Flow[] => {
    const n = nodes.find((x) => x.key === key);
    if (!n) return [];
    if (key === 'solar') return [{ id: 'solar>home', from: 'solar', to: 'home', w: n.w }];
    return n.w >= 0
      ? [{ id: `${key}>home`, from: key, to: 'home', w: n.w }]
      : [{ id: `home>${key}`, from: 'home', to: key, w: -n.w }];
  };
  const hub = [
    ...net('solar'),
    ...net('grid'),
    ...net('battery'),
    ...balance.flows.filter((f) => f.from === 'home' && present.has(f.to)),
  ];
  const totalLevel = level(Math.max(balance.home.w, balance.solar?.w ?? 0));
  return {
    nodes,
    balance,
    flows,
    hub,
    reference,
    homeLevel: totalLevel,
    empty: inputs.length === 0,
  };
}
