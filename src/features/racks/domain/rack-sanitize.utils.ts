// Keeps the rack fields of the items valid when a plan is loaded from storage, the server, a guest link or a file (same job as `withInfra`): `Item.mount`, `entities`, `gear`
// and `rack`. Every field is optional, bounded and re-checked; a mount that no longer fits (no such rack, a clash, a kind that is not equipment) is dropped and the piece stays a
// plain item. Then `syncMounts` derives the positions.
import { HEX_COLOR } from './rack-light.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { checkFit } from './rack-fit.utils';
import { syncMounts } from './rack-layout.utils';
import {
  MAX_GEAR_ENTITIES,
  MAX_LABEL,
  MAX_NOTES,
  MAX_SERIAL,
  RACK_LIGHT_STYLES,
  type GearNotes,
  type Mount,
  type RackLight,
  type RackLightStyle,
  type RackMeta,
} from './rack.model';

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
const MAX_ENTITY_LEN = 255;
const MAX_ALERT_MIN = 24 * 60;

export const isEntityId = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= MAX_ENTITY_LEN && ENTITY.test(v);

/** One line of plain text: control characters and markup characters out, spaces collapsed, bounded. Undefined when nothing is left. */
function line(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v
    .replace(/[\u0000-\u001f\u007f<>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
  return t || undefined;
}

/** Notes keep their line breaks (at most 8 lines). */
function paragraph(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f<>`]/g, ' ')
    .split('\n')
    .slice(0, 8)
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .trim()
    .slice(0, max)
    .trim();
  return t || undefined;
}

export function cleanGear(v: unknown): GearNotes | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const label = line(o.label, MAX_LABEL);
  const notes = paragraph(o.notes, MAX_NOTES);
  const serial = line(o.serial, MAX_SERIAL);
  const asset = line(o.asset, MAX_SERIAL);
  const out: GearNotes = {
    ...(label ? { label } : {}),
    ...(notes ? { notes } : {}),
    ...(serial ? { serial } : {}),
    ...(asset ? { asset } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** The LED strip settings: entity, style (from the list) and colour (`#rrggbb`, lower case). Undefined when nothing valid is left. */
export function cleanRackLight(v: unknown): RackLight | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const out: RackLight = {
    ...(isEntityId(o.entity) ? { entity: o.entity } : {}),
    ...(RACK_LIGHT_STYLES.includes(o.style as RackLightStyle)
      ? { style: o.style as RackLightStyle }
      : {}),
    ...(typeof o.color === 'string' && HEX_COLOR.test(o.color)
      ? { color: o.color.toLowerCase() }
      : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export function cleanRackMeta(v: unknown): RackMeta | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const alert =
    typeof o.alertMin === 'number' && Number.isFinite(o.alertMin)
      ? Math.min(MAX_ALERT_MIN, Math.max(1, Math.round(o.alertMin)))
      : undefined;
  const light = cleanRackLight(o.light);
  const out: RackMeta = {
    ...(isEntityId(o.door) ? { door: o.door } : {}),
    ...(isEntityId(o.rearDoor) ? { rearDoor: o.rearDoor } : {}),
    ...(alert ? { alertMin: alert } : {}),
    ...(light ? { light } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

export function cleanEntities(v: unknown, primary?: string): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const e of v) if (isEntityId(e) && e !== primary && !out.includes(e)) out.push(e);
  return out.length ? out.slice(0, MAX_GEAR_ENTITIES) : undefined;
}

/** The mount as plain numbers, or undefined when it is not one. Fit is checked separately. */
function shapeMount(v: unknown): Mount | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.rack !== 'string' || !o.rack || typeof o.u !== 'number' || !Number.isInteger(o.u))
    return undefined;
  return {
    rack: o.rack,
    u: o.u,
    ...(o.face === 'rear' ? { face: 'rear' as const } : {}),
    ...(o.slot === 1 ? { slot: 1 as const } : o.slot === 0 ? { slot: 0 as const } : {}),
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One item's own fields, made valid (not the mount: that needs the other items). The same object when nothing changes. */
function cleaned(it: Item): Item {
  const isRack = !!CATALOG[it.kind]?.rack;
  const isGear = !!CATALOG[it.kind]?.gear;
  const { mount: _m, entities: e, gear: g, rack: r, ...rest } = it;
  const entities = cleanEntities(e, it.entity);
  const gear = cleanGear(g);
  const rack = isRack ? cleanRackMeta(r) : undefined;
  const next: Item = {
    ...rest,
    ...(it.mount && isGear ? { mount: it.mount } : {}),
    ...(entities ? { entities } : {}),
    ...(gear ? { gear } : {}),
    ...(rack ? { rack } : {}),
  };
  return sameJson(
    [it.entities, it.gear, it.rack, !!it.mount === !!next.mount],
    [next.entities, next.gear, next.rack, true],
  )
    ? it
    : next;
}

/** The plan with every rack field made valid and every mounted piece placed by its rack. The same object when there is nothing to fix; a plan without racks is untouched. */
export function withRacks(plan: Plan): Plan {
  const touched = plan.items.some(
    (i) => i.mount || i.entities || i.gear || i.rack || CATALOG[i.kind]?.rack,
  );
  if (!touched) return plan;
  const byId = new Map(plan.items.map((i) => [i.id, i]));
  const accepted: Item[] = [];
  const items = plan.items.map((raw) => {
    const it = cleaned(raw);
    const shaped = it.mount ? shapeMount(it.mount) : undefined;
    if (!it.mount) return it;
    const rack = shaped ? byId.get(shaped.rack) : undefined;
    const ok =
      !!shaped && !!rack && rack.id !== it.id && checkFit(rack, accepted, it.kind, shaped).ok;
    if (!ok || !shaped) {
      const { mount: _drop, ...free } = it;
      return free;
    }
    const kept = sameJson(shaped, it.mount) ? it : { ...it, mount: shaped };
    accepted.push(kept);
    return kept;
  });
  const next = items.every((it, k) => it === plan.items[k]) ? plan : { ...plan, items };
  return syncMounts(next);
}
