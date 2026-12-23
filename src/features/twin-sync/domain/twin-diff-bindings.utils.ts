// The checks about what the plan's links point at: an entity that is gone or disabled, one that does not answer, one of the wrong kind of thing, one used twice, and a
// piece whose entity moved to another area in Home Assistant. Pure; one finding per stored link.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { domainOf } from '@/features/devices/domain/ha-state.model';
import { rackSubject } from '@/features/racks/domain/rack-twin-name.utils';
import type { Finding, Fix } from './twin-finding.model';
import {
  refKey,
  nameOfEntity,
  similarity,
  type Binding,
  type TwinContext,
} from './twin-index.utils';

const MIN = 60_000;
/** A reading that came back within this long is not worth a finding: integrations restart. */
export const UNAVAILABLE_GRACE_MS = 15 * MIN;
/** From here on the maintenance board owns an offline device (src/features/maintenance/domain/maintenance-auto.utils.ts OFFLINE_AFTER_MS). */
const DAY_MS = 24 * 60 * MIN;
const RELINK_MIN = 0.45;
const RELINK_MAX = 3;

const roomName = (ctx: TwinContext, id: string | undefined): string | undefined =>
  id ? ctx.roomById.get(id)?.name : undefined;

const where = (ctx: TwinContext, b: Binding): string => {
  const r = roomName(ctx, b.roomId);
  if (b.ref.site === 'item') {
    const racked = rackSubject(
      ctx.plan.items,
      b.ref.id,
      b.ref.field === 'door' ? 'door' : b.ref.field === 'light' ? 'light' : undefined,
    );
    if (racked) return racked;
    const label = b.kind ? CATALOG[b.kind]?.label : undefined;
    return `${label ?? 'A piece'}${r ? ` in ${r}` : ''}`;
  }
  if (b.ref.site === 'opening') return 'A door or window';
  if (b.ref.site === 'room') return `The room ${r ?? ''}`.trim();
  return 'A power line';
};

const ageMs = (ctx: TwinContext, entity: string): number | undefined => {
  const st = ctx.states[entity];
  const t = st?.last_changed ? Date.parse(st.last_changed) : NaN;
  return Number.isFinite(t) ? ctx.now - t : undefined;
};

/** The entities of the same domain nobody uses, best name match first (the usual cause of a missing entity is a rename). */
function relinkFixes(ctx: TwinContext, b: Binding): Fix[] {
  const pool = ctx.freeByDomain.get(domainOf(b.entity)) ?? [];
  const room = b.roomId ? ctx.roomAreas.get(b.roomId) : undefined;
  const ranked = pool
    .map((id) => {
      const area = ctx.entityArea.get(id);
      const bonus = area && room?.includes(area) ? 0.25 : 0;
      return {
        id,
        score:
          similarity(b.entity.slice(b.entity.indexOf('.') + 1), id.slice(id.indexOf('.') + 1)) +
          bonus,
      };
    })
    .filter((c) => c.score >= RELINK_MIN)
    .sort((x, y) => y.score - x.score || x.id.localeCompare(y.id))
    .slice(0, RELINK_MAX);
  return ranked.map((c, n) => ({
    id: `relink-${n}`,
    label: `Use ${nameOfEntity(ctx.states, c.id)}`,
    action: { type: 'relink', ref: b.ref, entity: c.id },
  }));
}

const unbindFix = (b: Binding): Fix => ({
  id: 'unbind',
  label: 'Remove the link',
  action: { type: 'unbind', ref: b.ref },
});

const base = (b: Binding, ctx: TwinContext) => ({
  entity: b.entity,
  ...(b.roomId ? { roomId: b.roomId, roomName: roomName(ctx, b.roomId) } : {}),
  ...(b.ref.site === 'item' ? { itemId: b.ref.id } : {}),
});

/** Domains that are never a switch, lamp, sensor or appliance a piece of furniture could stand for. */
const NEVER_ON_A_PIECE = [
  'weather',
  'sun',
  'zone',
  'calendar',
  'todo',
  'tts',
  'stt',
  'conversation',
];
/** For a few catalog categories, domains that clearly do not fit (a lamp wired to a temperature sensor shows nothing). */
const CLEARLY_WRONG: Record<string, readonly string[]> = {
  'Lighting & devices': ['sensor', 'binary_sensor', 'person', 'device_tracker'],
  Climate: ['light', 'media_player', 'camera', 'lock', 'person'],
  Sensors: [
    'light',
    'media_player',
    'climate',
    'fan',
    'humidifier',
    'vacuum',
    'water_heater',
    'person',
  ],
};

function wrongDomain(b: Binding): string | undefined {
  if (b.ref.site !== 'item' || b.ref.field !== 'entity') return undefined;
  const d = domainOf(b.entity);
  if (NEVER_ON_A_PIECE.includes(d)) return d;
  const def = b.kind && b.kind !== 'marker' ? CATALOG[b.kind] : undefined;
  if (!def) return undefined;
  if (CLEARLY_WRONG[def.cat]?.includes(d)) return d;
  if (def.light && ['sensor', 'binary_sensor'].includes(d) && def.cat !== 'Sensors') return d;
  return undefined;
}

const DOMAIN_WORD: Record<string, string> = {
  sensor: 'a sensor reading',
  binary_sensor: 'an on/off sensor',
  person: 'a person',
  device_tracker: 'a tracker',
  weather: 'the weather',
  sun: 'the sun',
  light: 'a light',
  media_player: 'a media player',
  climate: 'a thermostat',
  camera: 'a camera',
  lock: 'a lock',
};

/** Missing, disabled, unavailable and wrong-kind links, one finding per stored link. */
export function bindingFindings(ctx: TwinContext): Finding[] {
  const out: Finding[] = [];
  const known = Object.keys(ctx.states).length > 0;
  for (const b of ctx.bindings) {
    const st = ctx.states[b.entity];
    const reg = ctx.regEntity.get(b.entity);
    const subject = `${b.entity}:${refKey(b.ref)}`;
    const head = base(b, ctx);
    if (!st && known) {
      if (reg?.disabled) {
        out.push({
          id: `disabled-entity:${subject}`,
          kind: 'disabled-entity',
          severity: 'problem',
          category: 'bindings',
          title: `${where(ctx, b)} is linked to a disabled entity`,
          detail: `${b.entity} is switched off in Home Assistant, so the plan can never show it.`,
          ...head,
          fixes: [...relinkFixes(ctx, b), unbindFix(b)],
        });
      } else if (reg) {
        out.push({
          id: `unavailable:${subject}`,
          kind: 'unavailable',
          severity: 'warning',
          category: 'bindings',
          title: `${where(ctx, b)} gets no reading`,
          detail: `Home Assistant knows ${b.entity} but reports nothing for it. Its integration may not be running.`,
          ...head,
          fixes: [],
        });
      } else {
        out.push({
          id: `missing-entity:${subject}`,
          kind: 'missing-entity',
          severity: 'problem',
          category: 'bindings',
          title: `${where(ctx, b)} is linked to something that is gone`,
          detail: `${b.entity} no longer exists in Home Assistant. It may have been deleted or renamed.`,
          ...head,
          fixes: [...relinkFixes(ctx, b), unbindFix(b)],
        });
      }
      continue;
    }
    if (st?.state === 'unavailable') {
      const age = ageMs(ctx, b.entity);
      if (age === undefined || (age >= UNAVAILABLE_GRACE_MS && age < DAY_MS))
        out.push({
          id: `unavailable:${subject}`,
          kind: 'unavailable',
          severity: 'warning',
          category: 'bindings',
          title: `${where(ctx, b)} does not answer`,
          detail: `${nameOfEntity(ctx.states, b.entity)} is unavailable${age === undefined ? '' : ` since ${since(age)}`}.`,
          ...head,
          fixes: [],
        });
    }
    const bad = st ? wrongDomain(b) : undefined;
    if (bad)
      out.push({
        id: `wrong-domain:${subject}`,
        kind: 'wrong-domain',
        severity: 'warning',
        category: 'bindings',
        title: `${where(ctx, b)} is linked to ${DOMAIN_WORD[bad] ?? bad}`,
        detail: `${b.entity} cannot drive this piece, so it will show nothing useful.`,
        ...head,
        fixes: [...relinkFixes(ctx, b), unbindFix(b)],
      });
  }
  return out;
}

function since(ms: number): string {
  const m = Math.round(ms / MIN);
  return m < 90 ? `${m} min` : `${Math.round(m / 60)} h`;
}

/** The same entity on several pieces: fine for the spots of one fixture, wrong for a copy-paste mistake. */
export function duplicateFindings(ctx: TwinContext): Finding[] {
  const by = new Map<string, Binding[]>();
  for (const b of ctx.bindings)
    if (b.ref.site === 'item' && b.ref.field === 'entity')
      by.set(b.entity, [...(by.get(b.entity) ?? []), b]);
  const out: Finding[] = [];
  for (const [entity, list] of by) {
    if (list.length < 2) continue;
    const area = ctx.entityArea.get(entity);
    const keep =
      list.find((b) => b.roomId && area && ctx.roomAreas.get(b.roomId)?.includes(area)) ?? list[0];
    const others = list.filter((b) => b !== keep);
    out.push({
      id: `duplicate-binding:${entity}`,
      kind: 'duplicate-binding',
      severity: 'note',
      category: 'bindings',
      title: `${nameOfEntity(ctx.states, entity)} is used on ${list.length} pieces`,
      detail:
        'That is right when one switch drives several spots of one fixture. If it is a copy-paste slip, keep one.',
      entity,
      fixes: others.map((b, n): Fix => ({
        id: `unbind-${n}`,
        label: `Unlink ${where(ctx, b)}`,
        action: { type: 'unbind', ref: b.ref },
      })),
    });
  }
  return out;
}

/** A piece whose entity Home Assistant now puts in another area than the room the piece stands in. */
export function movedFindings(ctx: TwinContext): Finding[] {
  const out: Finding[] = [];
  for (const b of ctx.bindings) {
    if (b.ref.site !== 'item' || b.ref.field !== 'entity' || !b.roomId || b.mounted) continue;
    const area = ctx.entityArea.get(b.entity);
    const mine = ctx.roomAreas.get(b.roomId);
    if (!area || !mine?.length || mine.includes(area)) continue;
    const target = ctx.areaRooms.get(area)?.[0];
    if (!target) continue;
    const areaName = ctx.areaList.find((a) => a.id === area)?.name ?? area;
    out.push({
      id: `item-moved-area:${b.entity}:${refKey(b.ref)}`,
      kind: 'item-moved-area',
      severity: 'note',
      category: 'rooms',
      title: `${where(ctx, b)} now sits in ${areaName} in Home Assistant`,
      detail: `${nameOfEntity(ctx.states, b.entity)} was moved to ${areaName}. If you moved the real device, move it on the plan too.`,
      entity: b.entity,
      roomId: b.roomId,
      roomName: roomName(ctx, b.roomId),
      itemId: b.ref.id,
      areaId: area,
      fixes: [
        {
          id: 'move',
          label: `Move it to ${target.name}`,
          action: { type: 'move-item', itemId: b.ref.id, roomId: target.id },
        },
      ],
    });
  }
  return out;
}
