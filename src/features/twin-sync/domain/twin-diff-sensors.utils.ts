// Sensors that went quiet. Low batteries and devices offline for a day are the maintenance board's checks (src/features/maintenance/domain/maintenance-auto.utils.ts):
// they are read from there, not repeated, and the board's own snooze and "this is normal" choices apply here too. The one check of this file is the in-between case: a
// reading that should come in hours but has not. Pure.
import { domainOf } from '@/features/devices/domain/ha-state.model';
import {
  deriveAutoItems,
  type AutoItem,
} from '@/features/maintenance/domain/maintenance-auto.utils';
import { BATTERY_DEFAULT } from '@/features/maintenance/domain/maintenance.utils';
import { daysBetween } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { Finding } from './twin-finding.model';
import { nameOfEntity, type TwinContext } from './twin-index.utils';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Hours a sensor of this device class may stay silent before it is "stale". Classes that legitimately sit still for days (energy totals, gas, water) are absent. */
export const STALE_HOURS: Record<string, number> = {
  temperature: 12,
  humidity: 12,
  illuminance: 12,
  pressure: 12,
  co2: 12,
  pm25: 12,
  volatile_organic_compounds: 12,
  sound_pressure: 12,
  power: 3,
  current: 3,
  voltage: 3,
};

function quietOwnerItem(ctx: TwinContext, item: AutoItem): boolean {
  const m = ctx.plan.maintenance;
  if (m?.ignored?.includes(item.id)) return true;
  const until = m?.snoozed?.[item.id];
  return until !== undefined && daysBetween(ctx.today, until) > 0;
}

export type SensorChecks = { findings: Finding[]; watched: Set<string> };

export function sensorFindings(ctx: TwinContext): SensorChecks {
  const findings: Finding[] = [];
  const watched = new Set<string>();
  for (const e of ctx.boundEntities)
    if (['sensor', 'binary_sensor'].includes(domainOf(e))) watched.add(e);

  const auto = deriveAutoItems({
    plan: ctx.plan,
    states: ctx.states,
    now: ctx.now,
    entityArea: Object.fromEntries(ctx.entityArea),
    batteryBelow: ctx.plan.maintenance?.batteryBelow ?? BATTERY_DEFAULT,
  });
  const reported = new Set<string>();
  for (const a of auto) {
    if (!a.entity) continue;
    if (a.kind === 'battery') watched.add(a.entity);
    if (
      a.status !== 'due' ||
      (a.kind !== 'battery' && a.kind !== 'offline') ||
      quietOwnerItem(ctx, a)
    )
      continue;
    reported.add(a.entity);
    findings.push({
      id: `${a.kind === 'battery' ? 'low-battery' : 'offline'}:${a.entity}`,
      kind: a.kind === 'battery' ? 'low-battery' : 'offline',
      severity: 'warning',
      category: 'sensors',
      title: `${a.name}: ${a.text.toLowerCase()}`,
      detail:
        a.kind === 'battery'
          ? 'The maintenance board tracks this battery; change it there and mark it done.'
          : 'The maintenance board watches devices that stay offline for a day.',
      entity: a.entity,
      ...(a.roomId ? { roomId: a.roomId, roomName: a.roomName } : {}),
      ...(a.itemId ? { itemId: a.itemId } : {}),
      owner: 'maintenance',
      fixes: [],
    });
  }

  for (const entity of watched) {
    if (reported.has(entity)) continue;
    const st = ctx.states[entity];
    if (!st || st.state === 'unavailable' || st.state === 'unknown') continue;
    const hours = STALE_HOURS[st.attributes.device_class ?? ''];
    if (!hours) continue;
    const stamp = Date.parse(st.last_reported ?? st.last_updated ?? '');
    if (!Number.isFinite(stamp)) continue;
    const age = ctx.now - stamp;
    if (age < hours * HOUR || age >= DAY) continue; // a day or more is the maintenance board's
    findings.push({
      id: `stale-sensor:${entity}`,
      kind: 'stale-sensor',
      severity: 'warning',
      category: 'sensors',
      title: `${nameOfEntity(ctx.states, entity)} has not reported for ${Math.round(age / HOUR)} hours`,
      detail: `A ${st.attributes.device_class} sensor normally reports within ${hours} hours. Its battery or its connection may be failing.`,
      entity,
      fixes: [],
    });
  }
  return { findings, watched };
}
