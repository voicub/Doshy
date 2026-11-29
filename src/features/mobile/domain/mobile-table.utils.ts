// The tabular view of a mobile dashboard (docs/mobile.md): every device of the cards as one flat list that can be searched, sorted and grouped by room. Pure.
import { entitiesOfRoom } from '@/features/devices/domain/ha-areas.utils';
import type { MobileCard } from './mobile-dashboard.model';
import {
  actionOf,
  cardEntities,
  domainOf,
  isGone,
  isLit,
  nameOf,
  shortNumber,
  stateWords,
  type Home,
  type TileAction,
} from './mobile-view.utils';
import { roomItems } from '@/features/plans/domain/rooms.utils';

export type SortKey = 'name' | 'state' | 'room' | 'changed';
export const SORT_KEYS: readonly SortKey[] = ['name', 'state', 'room', 'changed'];
export const isSortKey = (v: unknown): v is SortKey => SORT_KEYS.includes(v as SortKey);

export type TableRow = {
  id: string;
  name: string;
  room: string;
  /** the state in words ("Open", "21.5°C") */
  state: string;
  /** when it last changed (ms since 1970), 0 = unknown */
  changed: number;
  /** a number to sort by when the state is one */
  number: number | null;
  action: TileAction;
  lit: boolean;
  gone: boolean;
};

export const NO_ROOM = 'Other';

/** Which room each device is in: furniture linked in a plan room, the room's Home Assistant areas, else the device's own area; the first wins. */
export function roomIndex(home: Home): Map<string, string> {
  const out = new Map<string, string>();
  const { plan } = home;
  if (plan) {
    for (const room of plan.rooms.filter((r) => !r.parent)) {
      for (const i of roomItems(plan, room))
        if (i.entity && !out.has(i.entity)) out.set(i.entity, room.name);
      for (const id of entitiesOfRoom(plan, room, home.entityArea, home.states, home.areas))
        if (!out.has(id)) out.set(id, room.name);
    }
  }
  const area = new Map(home.areas.map((a) => [a.id, a.name]));
  for (const [id, a] of Object.entries(home.entityArea))
    if (a && !out.has(id)) out.set(id, area.get(a) ?? NO_ROOM);
  return out;
}

/** The rows for these devices. `valueOnly`: "21.5" instead of "21.5°C" for plain readings. */
export function tableRows(
  ids: readonly string[],
  home: Home,
  rooms: Map<string, string>,
  valueOnly = false,
): TableRow[] {
  return ids.map((id) => {
    const st = home.states[id];
    const words = stateWords(st);
    const n = domainOf(id) === 'sensor' ? Number(st?.state) : NaN;
    const changed = st?.last_changed ? Date.parse(st.last_changed) : NaN;
    return {
      id,
      name: nameOf(id, home.states),
      room: rooms.get(id) ?? NO_ROOM,
      state: valueOnly && Number.isFinite(n) ? (shortNumber(st?.state) ?? words) : words,
      changed: Number.isFinite(changed) ? changed : 0,
      number: st && !isGone(st) && Number.isFinite(n) && String(st.state).trim() !== '' ? n : null,
      action: actionOf(id),
      lit: isLit(st),
      gone: isGone(st),
    };
  });
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Sorted copy. A number sorts as a number; "Other" (no room) comes last; ties fall back to the name so the order never jumps. */
export function sortRows(rows: readonly TableRow[], key: SortKey, desc = false): TableRow[] {
  const cmp = (a: TableRow, b: TableRow): number => {
    if (key === 'state')
      return a.number !== null && b.number !== null
        ? a.number - b.number
        : collator.compare(a.state, b.state);
    if (key === 'room')
      return a.room === b.room
        ? 0
        : a.room === NO_ROOM
          ? 1
          : b.room === NO_ROOM
            ? -1
            : collator.compare(a.room, b.room);
    if (key === 'changed') return b.changed - a.changed; // newest first
    return collator.compare(a.name, b.name);
  };
  return [...rows].sort((a, b) => (desc ? -1 : 1) * cmp(a, b) || collator.compare(a.name, b.name));
}

/** Rows whose name, room, state or id contain every word typed (not case-sensitive). */
export function filterRows(rows: readonly TableRow[], query: string): TableRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...rows];
  return rows.filter((r) => {
    const hay = `${r.name} ${r.room} ${r.state} ${r.id}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export type RowGroup = { room: string; rows: TableRow[] };

/** Rows under their room's heading, in the order the rooms first appear (so a room sort keeps its order). */
export function groupByRoom(rows: readonly TableRow[]): RowGroup[] {
  const groups = new Map<string, TableRow[]>();
  for (const r of rows) groups.set(r.room, [...(groups.get(r.room) ?? []), r]);
  return [...groups].map(([room, list]) => ({ room, rows: list }));
}

/** "just now", "5 min ago", "3 h ago", "2 d ago"; "unknown" without a time. */
export function agoWords(ms: number, now: number): string {
  if (!ms) return 'unknown';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Kinds of card whose devices belong in the dashboard-wide table. */
const TABLE_KINDS: readonly MobileCard['kind'][] = [
  'lights',
  'climate',
  'covers',
  'scenes',
  'people',
  'cameras',
  'media',
  'sensors',
  'weather',
  'entities',
  'table',
];

/**
 * The devices of the whole dashboard in one list: every entity-bearing card's devices once, in card order. A Table card with nothing picked lists the sensors
 * (as its registry entry says); in the dashboard-wide table that would flood it, so only picked ones count there.
 */
export function dashboardEntities(cards: readonly MobileCard[], home: Home): string[] {
  const seen = new Set<string>();
  for (const card of cards) {
    if (!TABLE_KINDS.includes(card.kind)) continue;
    const picked = card.entities?.length || card.roomIds?.length;
    if (card.kind === 'table' && !picked) continue;
    for (const id of tableCardEntities(card, home)) seen.add(id);
  }
  return [...seen];
}

/** What a Table card lists: picked devices, the picked rooms' devices (any kind), else every sensor and binary sensor, by name, at most `cap`. */
export function tableCardEntities(card: MobileCard, home: Home, cap = 400): string[] {
  if (card.kind !== 'table') return cardEntities(card, home);
  if (card.entities?.length) return card.entities;
  const rooms = roomIndex(home);
  const sort = (a: string, b: string) =>
    collator.compare(nameOf(a, home.states), nameOf(b, home.states));
  if (card.roomIds?.length) {
    const names = new Set(
      card.roomIds.map(
        (t) =>
          home.plan?.rooms.find((r) => r.id === t)?.name ??
          home.areas.find((a) => a.id === t)?.name,
      ),
    );
    return Object.keys(home.states)
      .filter((id) => names.has(rooms.get(id)))
      .sort(sort)
      .slice(0, cap);
  }
  return Object.keys(home.states)
    .filter((id) => ['sensor', 'binary_sensor'].includes(domainOf(id)))
    .sort(sort)
    .slice(0, cap);
}
