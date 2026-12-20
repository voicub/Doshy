// A fan drawn as a ceiling light counts, glows and is called a light, and a light drawn as a fan spins instead of shining. What an entity IS comes from one place
// (src/features/devices/domain/entity-class.utils.ts); this check compares it with the piece the plan draws for it, and offers the redraw (and, for a two gang wall switch with a
// "Fan" and a "Light" gang, the light that is missing next to the fan). Pure; one finding per linked piece.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { domainOf } from '@/features/devices/domain/ha-state.model';
import { classifyState, isLightKind } from '@/features/devices/domain/entity-class.utils';
import type { Finding, Fix } from './twin-finding.model';
import { nameOfEntity, type Binding, type TwinContext } from './twin-index.utils';
import { fanKindOf, pickFor } from './twin-kinds.utils';

/** Fan kinds that stand on their own. A ceiling fan often carries a light kit, so a light on one is right and never flagged. */
const FAN_ONLY_KINDS = ['ap_extractor_fan', 'ap_fan_floor', 'ap_fan_tower'];

const aOrAn = (label: string): string => `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`;

/** The light entity next to a fan: same device first, else the only one in the same area, that the plan does not show yet. */
function siblingLight(ctx: TwinContext, entity: string): string | undefined {
  const dev = ctx.regEntity.get(entity)?.deviceId ?? undefined;
  const area = ctx.entityArea.get(entity) ?? null;
  const free = Object.keys(ctx.states)
    .filter(
      (e) =>
        e !== entity &&
        !ctx.boundEntities.has(e) &&
        ['light', 'switch'].includes(domainOf(e)) &&
        classifyState(e, ctx.states[e]).cls === 'light' &&
        pickFor(ctx.states[e], ctx.regEntity.get(e))?.role === 'item',
    )
    .sort();
  const sameDevice = dev ? free.filter((e) => ctx.regEntity.get(e)?.deviceId === dev) : [];
  if (sameDevice.length) return sameDevice[0];
  const sameArea = area ? free.filter((e) => ctx.entityArea.get(e) === area) : [];
  return sameArea.length === 1 ? sameArea[0] : undefined;
}

function head(ctx: TwinContext, b: Binding, itemId: string) {
  const room = b.roomId ? ctx.roomById.get(b.roomId) : undefined;
  return {
    entity: b.entity,
    itemId,
    ...(room ? { roomId: room.id, roomName: room.name } : {}),
  };
}

/** The "Place the light" fix for the sibling, when there is one and the fan stands in a room. */
function placeLightFix(ctx: TwinContext, b: Binding): Fix | null {
  const sibling = b.roomId ? siblingLight(ctx, b.entity) : undefined;
  const pick = sibling ? pickFor(ctx.states[sibling], ctx.regEntity.get(sibling)) : null;
  if (!sibling || !pick || !b.roomId) return null;
  const device = ctx.regEntity.get(sibling)?.deviceId;
  return {
    id: 'place-light',
    label: `Place ${nameOfEntity(ctx.states, sibling)} as a light`,
    action: {
      type: 'place',
      placement: {
        entity: sibling,
        pick,
        roomId: b.roomId,
        ...(device ? { deviceId: device } : {}),
      },
    },
  };
}

function fanOnLight(ctx: TwinContext, b: Binding, itemId: string, why: string): Finding {
  const name = nameOfEntity(ctx.states, b.entity);
  const piece = aOrAn(CATALOG[b.kind ?? '']?.label.toLowerCase() ?? 'light');
  const redraw: Fix = {
    id: 'draw-fan',
    label: 'Draw it as a fan',
    action: { type: 'set-kind', itemId, kind: fanKindOf(name) },
  };
  const place = placeLightFix(ctx, b);
  return {
    id: `fan-on-light:${b.entity}:${itemId}`,
    kind: 'fan-on-light',
    severity: 'warning',
    category: 'bindings',
    title: `'${name}' is drawn as ${piece}`,
    detail: `${why} On the plan it is ${piece}, so it counts and glows as a light.`,
    ...head(ctx, b, itemId),
    fixes: place
      ? [
          redraw,
          place,
          { id: 'fix-both', label: 'Fix both', action: redraw.action, with: [place.action] },
        ]
      : [redraw],
  };
}

function lightOnFan(ctx: TwinContext, b: Binding, itemId: string, why: string): Finding {
  const name = nameOfEntity(ctx.states, b.entity);
  const piece = aOrAn(CATALOG[b.kind ?? '']?.label.toLowerCase() ?? 'fan');
  const kind = pickFor(ctx.states[b.entity], ctx.regEntity.get(b.entity))?.kind ?? 'ceiling_light';
  return {
    id: `light-on-fan:${b.entity}:${itemId}`,
    kind: 'light-on-fan',
    severity: 'note',
    category: 'bindings',
    title: `'${name}' is drawn as ${piece}`,
    detail: `${why} On the plan it is ${piece}, so it spins instead of shining.`,
    ...head(ctx, b, itemId),
    fixes: [
      { id: 'draw-light', label: 'Draw it as a light', action: { type: 'set-kind', itemId, kind } },
    ],
  };
}

/** Fans on a light fixture, lights on a fan. */
export function classFindings(ctx: TwinContext): Finding[] {
  const out: Finding[] = [];
  for (const b of ctx.bindings) {
    if (b.ref.site !== 'item' || b.ref.field !== 'entity' || !b.kind) continue;
    const st = ctx.states[b.entity];
    if (!st) continue;
    const c = classifyState(b.entity, st, b.kind);
    if (c.cls === 'fan' && isLightKind(b.kind)) out.push(fanOnLight(ctx, b, b.ref.id, c.why));
    else if (c.cls === 'light' && FAN_ONLY_KINDS.includes(b.kind))
      out.push(lightOnFan(ctx, b, b.ref.id, c.why));
  }
  return out;
}
