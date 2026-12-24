// Services of a piece of rack equipment (Proxmox guests, TrueNAS apps ...): what state each one is in, in words, how many are down, and what that does to the device's LED.
// Pure: states come in, nothing is read, logged or kept. A missing or unavailable status entity is `unavailable`, never "running".
import { domainOf } from '@/features/devices/domain/ha-state.model';
import type { Item } from '@/features/plans/domain/plan.model';
import { readoutOf, statusOf, type Chip, type RackStatus } from './rack-readout.utils';
import type { States } from './rack-reading.utils';
import type { ServiceKind, ServiceSpec } from './rack.model';

export type ServiceState = 'running' | 'stopped' | 'unavailable' | 'update';

/** In plain words, so a state is never told by colour alone. */
export const SERVICE_WORD: Readonly<Record<ServiceState, string>> = {
  running: 'Running',
  stopped: 'Stopped',
  unavailable: 'Unavailable',
  update: 'Update available',
};

export const SERVICE_KIND_WORD: Readonly<Record<ServiceKind, string>> = {
  vm: 'Virtual machine',
  container: 'Container',
  app: 'App',
  service: 'Service',
  storage: 'Storage',
};

/** States of a status text (Proxmox `sensor.<guest>_status`, a Docker state) that mean the thing is not running; `statusOf` only knows the off words of equipment. */
const STOPPED_WORDS: readonly string[] = [
  'stopped',
  'paused',
  'exited',
  'dead',
  'inactive',
  'created',
  'not_running',
];

/** An `update` entity says whether an update waits, not whether the thing runs: it is `update` when on, `running` when off. */
export function serviceState(svc: Pick<ServiceSpec, 'entity'>, states: States): ServiceState {
  const st = svc.entity ? states[svc.entity] : undefined;
  if (!st) return 'unavailable';
  const led: RackStatus = statusOf(svc, states);
  if (led === 'unknown') return 'unavailable';
  if (domainOf(st.entity_id) === 'update') return led === 'problem' ? 'update' : 'running';
  if (STOPPED_WORDS.includes(st.state.trim().toLowerCase())) return 'stopped';
  return led === 'off' || led === 'problem' ? 'stopped' : 'running';
}

export type ServiceView = {
  index: number;
  label: string;
  kind: ServiceKind;
  entity?: string;
  note?: string;
  state: ServiceState;
  word: string;
  /** CPU, memory, disk and uptime when the service links them. */
  readings: Chip[];
};

const MAX_READINGS = 4;

export function serviceViews(
  item: Pick<Item, 'services'>,
  states: States,
  now: number = Date.now(),
): ServiceView[] {
  return (item.services ?? []).map((s, index) => {
    const state = serviceState(s, states);
    return {
      index,
      label: s.label,
      kind: s.kind,
      ...(s.entity ? { entity: s.entity } : {}),
      ...(s.note ? { note: s.note } : {}),
      state,
      word: SERVICE_WORD[state],
      readings: readoutOf({ entities: s.entities }, undefined, states, now, MAX_READINGS),
    };
  });
}

/** The services a device has that are stopped (an unavailable one is not known to be down). */
export const stoppedServices = (
  item: { services?: readonly Pick<ServiceSpec, 'entity'>[] },
  states: States,
): Pick<ServiceSpec, 'entity'>[] =>
  (item.services ?? []).filter((s) => serviceState(s, states) === 'stopped');

/** "5 services", "1 service"; empty for a device with none. */
export const serviceCountText = (item: Pick<Item, 'services'>): string => {
  const n = item.services?.length ?? 0;
  return n ? `${n} ${n === 1 ? 'service' : 'services'}` : '';
};

/** "3 of 5 running", used by the count chip and the inspector summary. */
export function serviceSummary(views: readonly ServiceView[]): string {
  const up = views.filter((v) => v.state === 'running' || v.state === 'update').length;
  return `${up} of ${views.length} running`;
}

/**
 * The LED of a device with services: its own status, but a device with a stopped service shows `problem` (amber, a triangle). A device that is off keeps its own status
 * (the services below it say nothing new); one with no status of its own turns amber too.
 */
export function deviceStatus(
  item: Pick<Item, 'entity'> & { services?: readonly Pick<ServiceSpec, 'entity'>[] },
  states: States,
): RackStatus {
  const own = statusOf(item, states);
  return own !== 'off' && stoppedServices(item, states).length ? 'problem' : own;
}
