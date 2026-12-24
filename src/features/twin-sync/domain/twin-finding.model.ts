// The words of the twin: what the diff between the plan and Home Assistant can find, and the plan edits that fix each finding. A fix is DATA (a `FixAction`), applied
// by src/features/twin-sync/domain/twin-fixes.utils.ts to a plan in one pass, so a bulk fix is one undo step. Pure types.
import type { RackGearPlan } from '@/features/racks/domain/rack-twin-fix.utils';
import type { KindPick } from './twin-kinds.utils';

export type FindingKind =
  | 'missing-entity'
  | 'disabled-entity'
  | 'unavailable'
  | 'wrong-domain'
  | 'duplicate-binding'
  | 'unplaced-entity'
  | 'room-no-area'
  | 'area-no-room'
  | 'item-moved-area'
  | 'stale-sensor'
  | 'low-battery'
  | 'offline'
  | 'fan-on-light'
  | 'light-on-fan'
  | 'room-fan-unset'
  | 'rack-unracked'
  | 'rack-door-open'
  | 'rack-service-down';

/** problem: the twin is wrong now. warning: it will be soon or may be. note: worth a look, nothing is broken. */
export type Severity = 'problem' | 'warning' | 'note';
export type Category = 'bindings' | 'coverage' | 'rooms' | 'sensors';

/** Where in the plan an entity id is stored. */
export type BindingRef =
  | { site: 'item'; id: string; field: 'entity' }
  | { site: 'item'; id: string; field: 'param'; key: string }
  /** An extra entity of a rack's equipment (`Item.entities`), and a rack's door contacts (`Item.rack`). */
  | { site: 'item'; id: string; field: 'entities'; entity: string }
  | { site: 'item'; id: string; field: 'door'; key: 'door' | 'rearDoor' }
  | { site: 'item'; id: string; field: 'light' }
  | { site: 'opening'; id: string; field: 'entity' }
  | { site: 'room'; id: string; field: 'tempEntity' | 'humidityEntity' }
  | {
      site: 'room';
      id: string;
      field: 'presenceEntities' | 'powerEntities' | 'fans';
      entity: string;
    }
  | { site: 'flow'; id: string; field: 'entity' };

/** A thing to add to the plan for an entity. Where exactly it goes is decided when it is applied (so several placements in one go never overlap). */
export type Placement = {
  entity: string;
  pick: KindPick;
  roomId: string;
  /** The device the entity belongs to, for one marker per device. */
  deviceId?: string;
};

export type FixAction =
  | { type: 'relink'; ref: BindingRef; entity: string }
  | { type: 'unbind'; ref: BindingRef }
  | { type: 'link-area'; roomId: string; areaId: string }
  | { type: 'place'; placement: Placement }
  | { type: 'add-room'; areaId: string }
  | { type: 'set-room-fans'; roomId: string; entities: string[] }
  | { type: 'move-item'; itemId: string; roomId: string }
  /** Draw the piece as another catalog kind: the entity, spot, turn and level stay, the size is the new kind's. */
  | { type: 'set-kind'; itemId: string; kind: string }
  /** Mount a device in the roomiest rack that has room (the rack is chosen when the fix is applied). Skipped when the plan already links its entities. */
  | { type: 'rack-add'; gear: RackGearPlan }
  | { type: 'ignore'; ids: string[]; reason?: string }
  | { type: 'snooze'; ids: string[]; days: number };

export type Fix = {
  /** Unique within the finding. */
  id: string;
  /** What the button says, in plain words. */
  label: string;
  action: FixAction;
  /** Further actions applied in the same pass (one undo step) when this fix is chosen: "Fix both". */
  with?: FixAction[];
  /** Only the one-tap, always-safe fixes join a bulk run ("Fix all"). */
  bulk?: boolean;
};

export type Finding = {
  /** Stable for as long as the problem is the same thing: `kind:subject`. Ignoring and snoozing are stored by it. */
  id: string;
  kind: FindingKind;
  severity: Severity;
  category: Category;
  title: string;
  detail: string;
  entity?: string;
  roomId?: string;
  roomName?: string;
  itemId?: string;
  areaId?: string;
  /** The finding is about this rack: the card offers `Open rack`. */
  rackId?: string;
  /** Another panel owns this check (the maintenance board keeps batteries and offline devices): the finding says so and links there. */
  owner?: 'maintenance';
  fixes: Fix[];
};

export type HealthPart = {
  id: Category;
  label: string;
  /** 0..1 */
  ratio: number;
  /** How much of the score this part is, in percent. */
  weight: number;
  good: number;
  total: number;
  /** A plain sentence: "27 of 29 linked devices answer". */
  text: string;
};

export type Health = {
  /** 0..100, or null when there is nothing to compare yet (no Home Assistant states). */
  score: number | null;
  headline: string;
  parts: HealthPart[];
};

export type TwinReport = {
  findings: Finding[];
  /** Findings the owner ignored or snoozed (kept so the panel can list and restore them). */
  quiet: Finding[];
  health: Health;
};
