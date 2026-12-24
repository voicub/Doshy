import { domainOf, nameOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  KIND_LABEL,
  READING_LABEL,
  SERVICE_KINDS,
  SERVICE_READINGS,
  readingView,
  serviceGroupConfigs,
  serviceState,
  type ReadingView,
  type ServiceKind,
  type ServiceReading,
  type ServiceState,
} from '@/features/lovelace/domain/lovelace-services.utils';

// The groups of doshy-services as data: every row read from the states, sorted, counted for the header ("7 of 8 running") and described for a screen reader. Pure.

const KINDS = SERVICE_KINDS as readonly string[];

export type ServiceRow = {
  /** position in the config over all groups: the `row-N` element of its actions */ index: number;
  entity: string;
  name: string;
  kind: ServiceKind;
  icon: string | undefined;
  state: ServiceState;
  readings: Partial<Record<ServiceReading, ReadingView>>;
};

export type ServiceCounts = {
  total: number;
  running: number;
  stopped: number;
  unavailable: number;
  updates: number;
};
export type ServiceGroup = {
  name: string;
  icon: string | undefined;
  rows: ServiceRow[];
  counts: ServiceCounts;
};

export function countRows(rows: readonly ServiceRow[]): ServiceCounts {
  const c: ServiceCounts = {
    total: rows.length,
    running: 0,
    stopped: 0,
    unavailable: 0,
    updates: 0,
  };
  for (const r of rows) {
    c[r.state.status]++;
    if (r.state.update) c.updates++;
  }
  return c;
}

export const summaryText = (c: ServiceCounts): string => `${c.running} of ${c.total} running`;

/** What needs attention, in words with a tone: `1 stopped` (bad), `2 unavailable` (gone), `1 update available` (warn). Empty when all is well. */
export function attentionWords(
  c: ServiceCounts,
): { text: string; tone: 'bad' | 'gone' | 'warn' }[] {
  return [
    ...(c.stopped ? [{ text: `${c.stopped} stopped`, tone: 'bad' as const }] : []),
    ...(c.unavailable ? [{ text: `${c.unavailable} unavailable`, tone: 'gone' as const }] : []),
    ...(c.updates
      ? [
          {
            text: `${c.updates} ${c.updates === 1 ? 'update' : 'updates'} available`,
            tone: 'warn' as const,
          },
        ]
      : []),
  ];
}

export type ServiceLevel = 'ok' | 'warn' | 'alert';
/** Stopped is an alert, unavailable a warning, everything running is ok (an update does not change the level). */
export const levelOf = (c: ServiceCounts): ServiceLevel =>
  c.stopped ? 'alert' : c.unavailable ? 'warn' : 'ok';

/** The readings a card shows: `show` when it is a list of readings, else all of them. */
export function shownReadings(show: unknown): ServiceReading[] {
  if (!Array.isArray(show)) return [...SERVICE_READINGS];
  return SERVICE_READINGS.filter((r) => show.includes(r));
}

export type ServiceViewOptions = {
  show?: unknown;
  sort?: string;
  down_first?: boolean;
};

/** The groups ready to draw: every item read from `states`, sorted (by name when asked, down first when asked, else config order). */
export function serviceGroups(
  groups: unknown,
  states: HassStates,
  opts: ServiceViewOptions,
  now: number,
  locale?: string,
): ServiceGroup[] {
  const show = shownReadings(opts.show);
  let index = 0;
  return serviceGroupConfigs(groups).map((g) => {
    const rows = g.items.map((it): ServiceRow => {
      const st = states[it.entity];
      const readings: ServiceRow['readings'] = {};
      for (const k of show) {
        const id = it[k];
        if (typeof id === 'string' && id) readings[k] = readingView(k, states[id], now, locale);
      }
      return {
        index: index++,
        entity: it.entity,
        name: it.name || nameOf(st, it.entity),
        kind: KINDS.includes(String(it.kind))
          ? (it.kind as ServiceKind)
          : domainOf(it.entity) === 'update'
            ? 'app'
            : 'service',
        icon: it.icon,
        state: serviceState(st, it.update ? states[it.update] : undefined),
        readings,
      };
    });
    const sorted = rows.slice();
    if (opts.sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, locale));
    if (opts.down_first)
      sorted.sort(
        (a, b) => Number(a.state.status === 'running') - Number(b.state.status === 'running'),
      ); // stable: keeps the order above inside each rank
    return {
      name: g.name ?? '',
      icon: g.icon,
      rows: sorted,
      counts: countRows(rows),
    };
  });
}

/** The readings at least one row has: the columns of the table. */
export function readingColumns(groups: readonly ServiceGroup[]): ServiceReading[] {
  return SERVICE_READINGS.filter((k) => groups.some((g) => g.rows.some((r) => r.readings[k])));
}

/** A one line sentence for a row, for screen readers: `Docker, Container, Running, CPU 12%, Uptime 3d 4h`. */
export function rowLabel(row: ServiceRow): string {
  const reads = SERVICE_READINGS.flatMap((k) => {
    const v = row.readings[k];
    return v && !v.gone ? [`${READING_LABEL[k]} ${v.text}`] : [];
  });
  return [
    row.name,
    KIND_LABEL[row.kind],
    row.state.word,
    ...(row.state.update && row.state.word !== 'Update available' ? ['Update available'] : []),
    ...reads,
  ].join(', ');
}
