// Occupancy: who or what is in which room, fused from every sensor the plan knows. The shapes of the answer, the stored settings (privacy, hold time) and their sanitiser.
// The rules that turn sensors into these shapes: occupancy-fusion.utils.ts (rooms) and occupancy-people.utils.ts (who is where). Documented in docs/occupancy.md.
import { isRecord } from '@/core/utils/guards.utils';
import type { Pt } from '@/features/plans/domain/plan.model';

/** What a room says about itself: how sure we are somebody is there, and why. */
export type Evidence = {
  /** A plain sentence for the "Why?" list ("Office presence sensor is on since 14:02"). */
  text: string;
  /** The entity it came from, when there is one. */
  entity?: string;
  /** What this piece alone would make us believe (0 to 1) right now, after its decay. */
  weight: number;
  /** When it started (ms), for "3 min". */
  since?: number;
};

export type RoomOccupancy = {
  roomId: string;
  /** 0 (nobody) to 1 (certain): the noisy OR of the evidence. */
  confidence: number;
  /** How many people the sensors suggest: the targets a radar sees, a reported count, else 1 when occupied. */
  count: number;
  evidence: Evidence[];
  /** Where radars see people, in plan metres (empty when no radar reports positions). */
  targets: Pt[];
  /** The spot of the sensor that fired last: a person is probably near it. */
  anchor?: Pt;
  /** The newest time (ms) any sensor of the room said "somebody". */
  lastSeen?: number;
};

export type OccupantSource = 'sensor' | 'fixed' | 'fusion' | 'last' | 'default' | 'room';

/** One figure in the home: a named person or somebody the sensors see but nobody can name. */
export type Occupant = {
  /** Stable key: the person entity, or `anon:<room id>:<n>`. */
  id: string;
  kind: 'person' | 'unknown';
  entity?: string;
  name?: string;
  roomId: string;
  roomName: string;
  /** 0 to 1: how sure we are they are in this room (a fixed room is 1, a guess in a default room 0.3). */
  confidence: number;
  source: OccupantSource;
  /** Why, in plain words. Empty once the privacy settings hide it. */
  evidence: Evidence[];
  /** How long they have been there (ms timestamp of arrival), when a sensor tells it. */
  since?: number;
  /** A real position (a radar target), else undefined and the layer picks a plausible spot. */
  at?: Pt;
};

export type HouseOccupancy = {
  rooms: RoomOccupancy[];
  occupants: Occupant[];
};

// ---- settings (saved on this device) ------------------------------------------------------------------------------------------------------

export const PRIVACY = ['names', 'counts'] as const;
/** names: figures wear the person's letter; counts: everybody is an anonymous silhouette and the list shows only numbers. */
export type Privacy = (typeof PRIVACY)[number];

export const HOLD = ['short', 'normal', 'long'] as const;
/** How long a quiet room still counts as occupied: a multiplier on every decay time. */
export type Hold = (typeof HOLD)[number];
export const HOLD_FACTOR: Record<Hold, number> = { short: 0.5, normal: 1, long: 2 };

export type OccupancySettings = {
  privacy: Privacy;
  hold: Hold;
  /** Person entities that never show their name: they are drawn as a silhouette and listed as "Someone". */
  anonymous: string[];
};

export const defaultOccupancySettings = (): OccupancySettings => ({
  privacy: 'names',
  hold: 'normal',
  anonymous: [],
});

const ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const MAX_ANONYMOUS = 40;

/** Stored settings of any version or shape: every valid field is kept, the rest gets its default. */
export function parseOccupancySettings(raw: unknown): OccupancySettings {
  const r = isRecord(raw) ? raw : {};
  const anonymous = Array.isArray(r.anonymous)
    ? r.anonymous.filter((e): e is string => typeof e === 'string' && ID.test(e))
    : [];
  return {
    privacy: PRIVACY.find((p) => p === r.privacy) ?? 'names',
    hold: HOLD.find((h) => h === r.hold) ?? 'normal',
    anonymous: [...new Set(anonymous)].slice(0, MAX_ANONYMOUS),
  };
}

// ---- the numbers of the fusion model (documented in docs/occupancy.md) -------------------------------------------------------------------

/** A room counts as occupied from this confidence up. */
export const OCCUPIED_AT = 0.5;
/** Below this a figure is not drawn at all. */
export const VISIBLE_AT = 0.25;
