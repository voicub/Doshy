// What the Electrical and Network layers keep in the plan (`plan.infra`). Everything is optional and bounded; the pipes of the Water layer stay in `plan.utilities`
// (src/features/utilities/domain/utilities.utils.ts). Sanitising and edits: infra.utils.ts, circuits.utils.ts, network.utils.ts.

/** One breaker of the consumer unit and what it feeds. An item or a room is on at most one circuit. */
export type Circuit = {
  id: string;
  name: string;
  /** Breaker rating in amps. Absent = 16 A. */
  amps?: number;
  /** A power sensor (W or kW) that measures this circuit: gives the live load. */
  entity?: string;
  /** The item that is its consumer unit; absent = the first fuse box on the plan. */
  panel?: string;
  /** #rrggbb line colour; absent = a colour from the palette by position. */
  color?: string;
  /** Item ids fed directly. */
  items?: string[];
  /** Room ids: everything in the room that no other circuit claims is fed by this one. */
  rooms?: string[];
};

/** A cable between two network items (a router and a switch, a switch and an access point). */
export type NetLink = { a: string; b: string; kind?: 'ethernet' | 'powerline' | 'fibre' };

export type WifiBand = '2.4' | '5' | '6';

/** One signal reading taken by hand: "I am here and my phone says -62 dBm". */
export type SurveySample = {
  id: string;
  x: number;
  y: number;
  level?: string;
  band: WifiBand;
  dbm: number;
};

export type NetworkData = { links?: NetLink[]; survey?: SurveySample[] };

export type Infra = { circuits?: Circuit[]; network?: NetworkData };

export const LIMITS = {
  circuits: 64,
  refs: 300, // items or rooms on one circuit
  links: 100,
  samples: 300,
  name: 40,
  coord: 1000, // metres either side of the origin
} as const;
export const DEFAULT_AMPS = 16;
export const AMPS_RANGE = { min: 1, max: 125 } as const;
/** Mains voltage used to turn a breaker rating into watts. A knob: single phase 230 V; use 120 for North America. */
export const MAINS_VOLTS = 230;
export const DBM_RANGE = { min: -110, max: 0 } as const;
export const CIRCUIT_PALETTE = [
  '#ffb02e',
  '#27e0ff',
  '#7ee06a',
  '#ff6b9a',
  '#a78bfa',
  '#ff8a3d',
  '#4fb3ff',
  '#e6e04f',
] as const;
