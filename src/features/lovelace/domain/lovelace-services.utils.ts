import { isRecord } from '@/core/utils/guards.utils';
import type { ActionConfig, ElementConfig } from '@/features/lovelace/domain/lovelace-config.model';
import {
  domainOf,
  isGone,
  numberOf,
  unitOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import {
  clamp,
  durationText,
  formatNumber,
} from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';

// The building blocks of doshy-services as data: items and groups from the config, the status of a service in words and its CPU, memory, disk and uptime readings. Pure: `now` and
// the states come in as arguments. The groups, sorting and counts are in lovelace-services-groups.utils.ts.

export const SERVICE_KINDS = ['vm', 'container', 'app', 'service', 'storage'] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export const SERVICE_READINGS = ['cpu', 'memory', 'disk', 'uptime'] as const;
export type ServiceReading = (typeof SERVICE_READINGS)[number];
export const SERVICE_SORTS = ['config', 'name'] as const;

export const KIND_LABEL: Record<ServiceKind, string> = {
  vm: 'VM',
  container: 'Container',
  app: 'App',
  service: 'Service',
  storage: 'Storage',
};
export const KIND_ICON: Record<ServiceKind, string> = {
  vm: 'mdi:monitor',
  container: 'mdi:cube-outline',
  app: 'mdi:apps',
  service: 'mdi:cog-play-outline',
  storage: 'mdi:harddisk',
};
export const READING_LABEL: Record<ServiceReading, string> = {
  cpu: 'CPU',
  memory: 'Memory',
  disk: 'Disk',
  uptime: 'Uptime',
};

export type ServiceItem = {
  /** the status entity */ entity: string;
  name?: string;
  kind?: ServiceKind;
  cpu?: string;
  memory?: string;
  disk?: string;
  uptime?: string;
  update?: string;
  icon?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
};
export type ServiceGroupConfig = { name?: string; icon?: string; items?: unknown };

export type ServiceStatus = 'running' | 'stopped' | 'unavailable';
export type ServiceState = {
  status: ServiceStatus;
  /** Running, Stopped, Unavailable, Update available, or the state in words */ word: string;
  update: boolean;
};

const RUNNING: readonly string[] = [
  'on',
  'running',
  'online',
  'started',
  'up',
  'active',
  'ok',
  'connected',
  'true',
  'healthy',
];
const STOPPED: readonly string[] = [
  'off',
  'stopped',
  'offline',
  'down',
  'exited',
  'dead',
  'failed',
  'error',
  'paused',
  'suspended',
  'inactive',
  'disconnected',
  'false',
];
/** device classes where `on` means something is wrong */
const INVERTED: readonly string[] = ['problem'];

const words = (t: string): string => {
  const s = t.replaceAll('_', ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Whether the service is up, in words. An `update.*` status entity is up unless unavailable ("Up to date" or "Update available"); an `update` entity on any row adds the flag. */
export function serviceState(st: HassEntity | undefined, update?: HassEntity): ServiceState {
  const flag = update?.state === 'on';
  if (!st || isGone(st)) return { status: 'unavailable', word: 'Unavailable', update: flag };
  const s = st.state.trim().toLowerCase();
  if (domainOf(st.entity_id) === 'update') {
    const on = s === 'on';
    return { status: 'running', word: on ? 'Update available' : 'Up to date', update: on || flag };
  }
  if (INVERTED.includes(String(st.attributes.device_class)) && (s === 'on' || s === 'off'))
    return s === 'on'
      ? { status: 'stopped', word: 'Problem', update: flag }
      : { status: 'running', word: 'OK', update: flag };
  if (RUNNING.includes(s) || numberOf(st) !== null)
    return { status: 'running', word: 'Running', update: flag };
  if (STOPPED.includes(s)) return { status: 'stopped', word: 'Stopped', update: flag };
  return { status: 'unavailable', word: words(st.state), update: flag };
}

export type ReadingView = {
  text: string;
  /** 0..100 for a percentage, else null (no bar) */ pct: number | null;
  level: 'ok' | 'warn' | 'alert';
  gone: boolean;
};

const PCT_WARN = 75;
const PCT_ALERT = 90;
const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  sec: 1,
  min: 60,
  m: 60,
  h: 3600,
  d: 86400,
};

/** Seconds of uptime from a duration sensor (its unit) or a timestamp sensor (the time it started); null when it is neither. */
export function uptimeSeconds(st: HassEntity | undefined, now: number): number | null {
  if (!st || isGone(st)) return null;
  const n = numberOf(st);
  if (n !== null) return n * (UNIT_SECONDS[unitOf(st).toLowerCase()] ?? 1);
  const t = parseDateText(st.state);
  return Number.isFinite(t) ? Math.max(0, (now - t) / 1000) : null;
}

const GONE_READING: ReadingView = { text: '-', pct: null, level: 'ok', gone: true };

/** One reading as text, a percentage for a bar and the level of that percentage. A sensor that reports nothing is `-`. */
export function readingView(
  kind: ServiceReading,
  st: HassEntity | undefined,
  now: number,
  locale?: string,
): ReadingView {
  if (!st || isGone(st)) return GONE_READING;
  if (kind === 'uptime') {
    const s = uptimeSeconds(st, now);
    return s === null
      ? GONE_READING
      : { text: durationText(s), pct: null, level: 'ok', gone: false };
  }
  const n = numberOf(st);
  if (n === null) return { text: words(st.state), pct: null, level: 'ok', gone: false };
  const unit = unitOf(st);
  const text = formatNumber(n, n >= 10 ? 0 : 1, locale);
  if (unit !== '%' && unit !== '')
    return { text: `${text} ${unit}`, pct: null, level: 'ok', gone: false };
  const pct = clamp(n, 0, 100);
  return {
    text: `${text}%`,
    pct,
    level: pct >= PCT_ALERT ? 'alert' : pct >= PCT_WARN ? 'warn' : 'ok',
    gone: false,
  };
}

const ENTITY_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/** The rows of one group's `items:`: a bare string is an entity id; rows without an entity id are dropped. */
export function serviceItems(list: unknown): ServiceItem[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((r: unknown): ServiceItem[] => {
    if (typeof r === 'string') return ENTITY_RE.test(r) ? [{ entity: r }] : [];
    if (!isRecord(r) || typeof r.entity !== 'string' || !ENTITY_RE.test(r.entity)) return [];
    return [r as ServiceItem];
  });
}

/** The groups of `groups:` with their items; a group with no usable item is dropped. */
export function serviceGroupConfigs(
  groups: unknown,
): { name?: string; icon?: string; items: ServiceItem[] }[] {
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((g: unknown) => {
    if (!isRecord(g)) return [];
    const items = serviceItems(g.items);
    if (!items.length) return [];
    return [
      {
        name: typeof g.name === 'string' ? g.name : undefined,
        icon: typeof g.icon === 'string' ? g.icon : undefined,
        items,
      },
    ];
  });
}

/** Every entity a services config reads (status, readings, update): what the card watches. */
export function serviceEntityIds(groups: unknown): string[] {
  return serviceGroupConfigs(groups).flatMap((g) =>
    g.items.flatMap((i) =>
      [i.entity, i.cpu, i.memory, i.disk, i.uptime, i.update].filter(
        (x): x is string => typeof x === 'string',
      ),
    ),
  );
}

export const rowElementId = (index: number): string => `row-${index}`;

/** Element settings `row-N` carrying the actions of row N: its own tap, else more info of the status entity; its own hold; its own double tap. */
export function serviceElements(groups: unknown): Record<string, ElementConfig> {
  const out: Record<string, ElementConfig> = {};
  let i = 0;
  for (const g of serviceGroupConfigs(groups))
    for (const it of g.items) {
      const e: ElementConfig = { tap_action: it.tap_action ?? { action: 'more-info' } };
      if (it.hold_action) e.hold_action = it.hold_action;
      if (it.double_tap_action) e.double_tap_action = it.double_tap_action;
      out[rowElementId(i++)] = e;
    }
  return out;
}
