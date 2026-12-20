// Devices Home Assistant has that the plan does not show. One candidate per device (a Zigbee sensor with a temperature, a humidity and a battery entity is one marker), the
// best entity of the device standing for it, and nothing for a device any of whose entities is already on the plan. Shared by the diff and by the sync. Pure.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { classifyState } from '@/features/devices/domain/entity-class.utils';
import type { Room } from '@/features/plans/domain/plan.model';
import type { Finding } from './twin-finding.model';
import { nameOfEntity, type TwinContext } from './twin-index.utils';
import { pickFor, type KindPick } from './twin-kinds.utils';

export type Candidate = {
  /** The device id, or the entity id when it has no device. */
  key: string;
  deviceId?: string;
  entity: string;
  pick: KindPick;
  areaId: string | null;
  name: string;
};

/** The one marker a device stands under: its id, except that a fan switch is a marker of its own (a two gang wall switch with a "Fan" and a "Light" gang is two things on the plan). */
export function markerKey(
  entity: string,
  deviceId: string | undefined,
  st: HAState | undefined,
): string {
  if (!deviceId) return entity;
  const domain = domainOf(entity);
  const fanSwitch =
    (domain === 'switch' || domain === 'input_boolean') && classifyState(entity, st).cls === 'fan';
  return fanSwitch ? `${deviceId}#fan` : deviceId;
}

export function candidates(ctx: TwinContext): Candidate[] {
  const represented = new Set<string>();
  for (const e of ctx.boundEntities)
    represented.add(markerKey(e, ctx.regEntity.get(e)?.deviceId ?? undefined, ctx.states[e]));
  const deviceName = new Map(ctx.registry.devices.map((d) => [d.id, d]));
  const best = new Map<string, Candidate>();
  for (const [entity, st] of Object.entries(ctx.states)) {
    if (ctx.boundEntities.has(entity)) continue;
    const reg = ctx.regEntity.get(entity);
    const dev = reg?.deviceId ?? undefined;
    const key = markerKey(entity, dev, st);
    if (dev && (represented.has(key) || deviceName.get(dev)?.disabled)) continue;
    const pick = pickFor(st, reg);
    if (!pick) continue;
    const cur = best.get(key);
    if (
      cur &&
      (cur.pick.priority < pick.priority ||
        (cur.pick.priority === pick.priority && cur.entity < entity))
    )
      continue;
    best.set(key, {
      key,
      ...(dev ? { deviceId: dev } : {}),
      entity,
      pick,
      areaId: ctx.entityArea.get(entity) ?? (dev ? (deviceName.get(dev)?.areaId ?? null) : null),
      name: (dev ? deviceName.get(dev)?.name : undefined) ?? nameOfEntity(ctx.states, entity),
    });
  }
  return [...best.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** The room a candidate belongs in: the first room standing for its area. */
export const roomOfCandidate = (ctx: TwinContext, c: Candidate): Room | undefined =>
  c.areaId ? ctx.areaRooms.get(c.areaId)?.[0] : undefined;

const areaName = (ctx: TwinContext, id: string | null): string | undefined =>
  id ? ctx.areaList.find((a) => a.id === id)?.name : undefined;

export function coverageFindings(ctx: TwinContext): { findings: Finding[]; total: number } {
  const all = candidates(ctx);
  const findings = all.map((c): Finding => {
    const room = roomOfCandidate(ctx, c);
    const area = areaName(ctx, c.areaId);
    const detail = room
      ? `It is in ${room.name} in Home Assistant, and not on the plan yet.`
      : area
        ? `It is in ${area} in Home Assistant, which has no room on the plan yet.`
        : 'It has no area in Home Assistant, so there is no room to put it in.';
    return {
      id: `unplaced-entity:${c.key}`,
      kind: 'unplaced-entity',
      severity: 'note',
      category: 'coverage',
      title: `${c.name} (${c.pick.label}) is not on the plan`,
      detail,
      entity: c.entity,
      ...(room ? { roomId: room.id, roomName: room.name } : {}),
      ...(c.areaId ? { areaId: c.areaId } : {}),
      fixes: room
        ? [
            {
              id: 'place',
              label: `Place it in ${room.name}`,
              bulk: true,
              action: {
                type: 'place',
                placement: {
                  entity: c.entity,
                  pick: c.pick,
                  roomId: room.id,
                  ...(c.deviceId ? { deviceId: c.deviceId } : {}),
                },
              },
            },
          ]
        : [],
    };
  });
  // Devices the plan already shows count as placed.
  const placed = new Set<string>();
  for (const e of ctx.boundEntities) {
    const reg = ctx.regEntity.get(e);
    const st = ctx.states[e];
    if (st && pickFor(st, reg)) placed.add(markerKey(e, reg?.deviceId ?? undefined, st));
  }
  return { findings, total: all.length + placed.size };
}

/** Domains the coverage count looks at, for the panel's plain-words list. */
export const coverageDomain = (c: Candidate): string => domainOf(c.entity);
