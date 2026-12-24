// Twin health, the rack family: homelab devices Home Assistant has in a homelab like area that no rack holds yet (`rack-unracked`), and a rack door that has stayed open too long
// (`rack-door-open`) and a service of a rack device that is stopped (`rack-service-down`, a warning). The first two are notes and never scored (they are not links that break). Pure: states, registry and the clock come in through the twin's context, which the twin only
// rebuilds outside a replay, so a past moment never raises a door alert.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Finding } from '@/features/twin-sync/domain/twin-finding.model';
import type { TwinContext } from '@/features/twin-sync/domain/twin-index.utils';
import { doorOpenTooLong, doorSince } from './rack-door.utils';
import { buildCandidates, linkedEntityIds, type ImportCandidate } from './rack-import.utils';
import { HOMELAB_AREA_WORDS } from './rack-import-kinds.constants';
import { gearName, uniqueNames } from './rack-names.utils';
import { racksOf } from './rack-ops.utils';
import { serviceState } from './rack-service.utils';
import type { RackGearPlan } from './rack-twin-fix.utils';

/** Minutes a rack door may stay open before the note, when the rack does not say (`Item.rack.alertMin`). */
export const DEFAULT_DOOR_MINUTES = 10;

const homelabName = (name: string | undefined): boolean =>
  (name ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((w) => HOMELAB_AREA_WORDS.includes(w));

/** Candidates of the devices in homelab like areas, as the import wizard would offer them: only what the plan does not link yet, and no weak guess (a low confidence one is noise in a note). */
function unracked(ctx: TwinContext): ImportCandidate[] {
  const areas = new Set(ctx.registry.areas.filter((a) => homelabName(a.name)).map((a) => a.id));
  if (!areas.size) return [];
  const devices = new Set(
    ctx.registry.devices
      .filter((d) => !d.disabled && d.areaId && areas.has(d.areaId))
      .map((d) => d.id),
  );
  const pool: HAState[] = [];
  for (const st of Object.values(ctx.states)) {
    const reg = ctx.regEntity.get(st.entity_id);
    const area = ctx.entityArea.get(st.entity_id);
    if ((reg?.deviceId && devices.has(reg.deviceId)) || (area && areas.has(area))) pool.push(st);
  }
  return buildCandidates(pool, ctx.registry, linkedEntityIds(ctx.plan)).filter(
    (c) => !c.alreadyLinked && c.confidence !== 'low' && !c.elsewhere && homelabName(c.area),
  );
}

const gearOf = (c: ImportCandidate): RackGearPlan => ({
  kind: c.kind,
  label: c.name,
  ...(c.primary ? { entity: c.primary } : {}),
  entities: c.extras,
  ...(c.face ? { face: c.face } : {}),
});

/** One note per homelab device outside every rack. The fix mounts it in the roomiest rack and is left out when the plan has no rack at all. */
function unrackedFindings(ctx: TwinContext): Finding[] {
  const hasRack = racksOf(ctx.plan).length > 0;
  return unracked(ctx).map((c): Finding => ({
    id: `rack-unracked:${c.key}`,
    kind: 'rack-unracked',
    severity: 'note',
    category: 'coverage',
    title: `${c.name} is not in a rack`,
    detail: `Home Assistant has it in the ${c.area} area: ${c.why}. ${
      hasRack
        ? 'In a rack the plan shows whether it is up.'
        : 'Add a rack from the catalog to give it a place.'
    }`,
    ...(c.primary ? { entity: c.primary } : {}),
    fixes: hasRack
      ? [
          {
            id: 'add-to-rack',
            label: 'Add to rack',
            action: { type: 'rack-add', gear: gearOf(c) },
            bulk: true,
          },
        ]
      : [],
  }));
}

const minutesText = (n: number): string => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

/** A rack whose door contact (front or rear) has said open for longer than the rack's own limit, or ten minutes. */
function doorFindings(ctx: TwinContext): Finding[] {
  const racks = racksOf(ctx.plan);
  const names = uniqueNames(racks);
  const out: Finding[] = [];
  for (const rack of racks) {
    const minutes = rack.rack?.alertMin ?? DEFAULT_DOOR_MINUTES;
    const open = (['door', 'rearDoor'] as const).filter((key) =>
      doorOpenTooLong(rack.rack?.[key], ctx.states, ctx.now, minutes),
    );
    if (!open.length) continue;
    const entity = rack.rack?.[open[0]];
    const side =
      open.length > 1 ? 'Both doors' : open[0] === 'rearDoor' ? 'The rear door' : 'The door';
    out.push({
      id: `rack-door-open:${rack.id}`,
      kind: 'rack-door-open',
      severity: 'note',
      category: 'sensors',
      title: `The rack door has been open for more than ${minutesText(minutes)}`,
      detail: `${side} of ${names.get(rack.id)} is ${doorSince(entity, ctx.states, ctx.now) ?? 'open'}. Close it so the air keeps flowing through the rack.`,
      ...(entity ? { entity } : {}),
      itemId: rack.id,
      rackId: rack.id,
      fixes: [],
    });
  }
  return out;
}

/** A service of a rack device (a Proxmox guest, a TrueNAS app) whose status entity says stopped. One warning per service; no fix: starting it is done in Proxmox or TrueNAS, never from here. */
function serviceFindings(ctx: TwinContext): Finding[] {
  const racks = racksOf(ctx.plan);
  const names = uniqueNames(racks);
  const out: Finding[] = [];
  for (const item of ctx.plan.items) {
    const rackId = item.mount?.rack;
    if (!rackId || !item.services?.length) continue;
    for (const svc of item.services) {
      if (serviceState(svc, ctx.states) !== 'stopped') continue;
      out.push({
        id: `rack-service-down:${item.id}:${svc.label.toLowerCase()}`,
        kind: 'rack-service-down',
        severity: 'warning',
        category: 'sensors',
        title: `${svc.label} is stopped`,
        detail: `It runs on ${gearName(item)} in ${names.get(rackId) ?? 'the rack'}. Start it in Proxmox or TrueNAS: Doshy only shows its state.`,
        ...(svc.entity ? { entity: svc.entity } : {}),
        itemId: item.id,
        rackId,
        fixes: [],
      });
    }
  }
  return out;
}

/** Every finding of the rack family. */
export const rackFindings = (ctx: TwinContext): Finding[] => [
  ...unrackedFindings(ctx),
  ...doorFindings(ctx),
  ...serviceFindings(ctx),
];
