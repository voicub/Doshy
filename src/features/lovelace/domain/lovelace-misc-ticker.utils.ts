import type { RuleConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { isRecord } from '@/core/utils/guards.utils';
import { nameOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { durationText } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { ruleHolds } from '@/features/lovelace/domain/lovelace-rules.utils';
import {
  batteryLevel,
  changedAt,
  isOpen,
  isUnavailable,
  stateAgeMs,
} from '@/features/lovelace/domain/lovelace-misc-state.utils';

// The alerts and anomaly feed of doshy-ticker as data: items from rule rows, Home Assistant's persistent notifications, automatic problems (unavailable, low battery, open too
// long) and static notes; sorted newest first (or most severe first). Pure.

export const SEVERITIES = ['critical', 'warning', 'info'] as const;
export type Severity = (typeof SEVERITIES)[number];
const RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
export const isSeverity = (v: unknown): v is Severity =>
  typeof v === 'string' && (SEVERITIES as readonly string[]).includes(v);
const severityOf = (v: unknown, fallback: Severity): Severity => (isSeverity(v) ? v : fallback);

export type TickerSource = 'alert' | 'notification' | 'unavailable' | 'battery' | 'open' | 'note';

export type TickerItem = {
  id: string;
  source: TickerSource;
  severity: Severity;
  /** the text; for `alert` and `note` rows it is a template the card renders against `entity` */ message: string;
  template: boolean;
  icon?: string;
  entity?: string;
  /** when the problem began (ms), when known */ since?: number;
  notificationId?: string;
};

export type AlertRow = {
  entity?: string;
  attribute?: string;
  operator?: RuleConfig['operator'];
  value?: RuleConfig['value'];
  value2?: number;
  message?: string;
  severity?: string;
  icon?: string;
};
export type NoteRow = { text?: string; severity?: string; icon?: string; entity?: string };

export type TickerTexts = { unavailable: string; battery: string; open: string };
export const DEFAULT_TEXTS: TickerTexts = {
  unavailable: '{name} is unavailable',
  battery: 'Low battery: {name} ({value}%)',
  open: '{name} has been open for {time}',
};

export type TickerOptions = {
  alerts?: readonly AlertRow[];
  notes?: readonly NoteRow[];
  notifications?: readonly PersistentNotification[];
  notificationSeverity?: Severity;
  entities?: readonly string[];
  checkUnavailable?: boolean;
  checkBattery?: boolean;
  batteryBelow?: number;
  checkOpen?: boolean;
  openMinutes?: number;
  texts?: Partial<TickerTexts>;
  now: number;
};

/** `{name} is {value}`: the three placeholders of the automatic messages. */
export const fillText = (
  tpl: string,
  v: { name: string; value?: string | number; time?: string },
): string =>
  tpl
    .replaceAll('{name}', v.name)
    .replaceAll('{value}', String(v.value ?? ''))
    .replaceAll('{time}', v.time ?? '');

export const DEFAULT_ALERT_MESSAGE = '{{ name }}: {{ state }}';
export const DEFAULT_ICON: Record<Severity, string> = {
  critical: 'mdi:alert-octagon',
  warning: 'mdi:alert',
  info: 'mdi:information',
};

// ---- persistent notifications --------------------------------------------------------------------------------------------------------

export type PersistentNotification = {
  notification_id: string;
  title?: string | null;
  message?: string;
  created_at?: string;
  status?: string;
};
export type NotificationMap = Record<string, PersistentNotification>;

const asNotifications = (v: unknown): NotificationMap =>
  isRecord(v)
    ? Object.fromEntries(
        Object.entries(v).flatMap(([id, n]) =>
          isRecord(n)
            ? [
                [
                  id,
                  {
                    ...(n as PersistentNotification),
                    notification_id: String(n.notification_id ?? id),
                  },
                ],
              ]
            : [],
        ),
      )
    : {};

/** The notifications after one `persistent_notification/subscribe` message: `current` replaces all, `added` and `updated` merge, `removed` deletes. Anything else is ignored. */
export function applyNotificationMessage(current: NotificationMap, msg: unknown): NotificationMap {
  if (!isRecord(msg)) return current;
  const incoming = asNotifications(msg.notifications);
  switch (msg.type) {
    case 'current':
      return incoming;
    case 'added':
    case 'updated':
      return { ...current, ...incoming };
    case 'removed': {
      const next = { ...current };
      for (const id of Object.keys(incoming)) delete next[id];
      return next;
    }
    default:
      return current;
  }
}

/** Plain text of a Markdown message (notifications are Markdown): links, emphasis, headings and line breaks flattened. */
export const stripMarkdown = (md: string): string =>
  md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~>#]+/g, '')
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

// ---- items ---------------------------------------------------------------------------------------------------------------------------

const asRows = <T>(v: readonly T[] | undefined): readonly T[] =>
  Array.isArray(v) ? (v.filter((r) => isRecord(r)) as T[]) : [];

function alertItems(rows: readonly AlertRow[], states: HassStates): TickerItem[] {
  return rows.flatMap((row, i) => {
    const st = row.entity ? states[row.entity] : undefined;
    if (!row.entity || !st || !ruleHolds(row as RuleConfig, states, st)) return [];
    const severity = severityOf(row.severity, 'warning');
    const item: TickerItem = {
      id: `alert-${i}`,
      source: 'alert',
      severity,
      message: row.message || DEFAULT_ALERT_MESSAGE,
      template: true,
      icon: row.icon,
      entity: row.entity,
      since: changedAt(st),
    };
    return [item];
  });
}

function problemItems(states: HassStates, o: TickerOptions, texts: TickerTexts): TickerItem[] {
  const out: TickerItem[] = [];
  const below = typeof o.batteryBelow === 'number' ? o.batteryBelow : 20;
  const limitMs = (typeof o.openMinutes === 'number' ? o.openMinutes : 10) * 60_000;
  for (const id of o.entities ?? []) {
    const st: HassEntity | undefined = states[id];
    if (!st) continue;
    const name = nameOf(st, id);
    if (o.checkUnavailable !== false && isUnavailable(st)) {
      out.push({
        id: `unavailable-${id}`,
        source: 'unavailable',
        severity: 'warning',
        message: fillText(texts.unavailable, { name }),
        template: false,
        entity: id,
        since: changedAt(st),
      });
      continue;
    }
    const level = o.checkBattery !== false ? batteryLevel(st) : null;
    if (level !== null && level < below)
      out.push({
        id: `battery-${id}`,
        source: 'battery',
        severity: level < below / 2 ? 'critical' : 'warning',
        message: fillText(texts.battery, { name, value: Math.round(level) }),
        template: false,
        entity: id,
        since: changedAt(st),
      });
    const age = o.checkOpen !== false && isOpen(st) ? stateAgeMs(st, o.now) : null;
    if (age !== null && age >= limitMs)
      out.push({
        id: `open-${id}`,
        source: 'open',
        severity: age >= limitMs * 6 ? 'critical' : 'warning',
        message: fillText(texts.open, { name, time: durationText(age / 1000) }),
        template: false,
        entity: id,
        since: changedAt(st),
      });
  }
  return out;
}

/** Every item the card would show, unsorted and uncapped. */
export function buildTickerItems(states: HassStates, o: TickerOptions): TickerItem[] {
  const texts = {
    ...DEFAULT_TEXTS,
    ...Object.fromEntries(
      Object.entries(o.texts ?? {}).filter(([, v]) => typeof v === 'string' && v),
    ),
  } as TickerTexts;
  const notifications = (o.notifications ?? []).map((n): TickerItem => {
    const title = n.title ? stripMarkdown(String(n.title)) : '';
    const body = stripMarkdown(String(n.message ?? ''));
    const since = Date.parse(n.created_at ?? '');
    return {
      id: `notification-${n.notification_id}`,
      source: 'notification',
      severity: o.notificationSeverity ?? 'info',
      message: [title, body].filter(Boolean).join(': ') || n.notification_id,
      template: false,
      icon: 'mdi:bell',
      notificationId: n.notification_id,
      since: Number.isFinite(since) ? since : undefined,
    };
  });
  const notes = asRows(o.notes).flatMap((n, i): TickerItem[] =>
    n.text
      ? [
          {
            id: `note-${i}`,
            source: 'note',
            severity: severityOf(n.severity, 'info'),
            message: n.text,
            template: true,
            icon: n.icon,
            entity: n.entity,
          },
        ]
      : [],
  );
  return [
    ...alertItems(asRows(o.alerts), states),
    ...notifications,
    ...problemItems(states, o, texts),
    ...notes,
  ];
}

export type TickerSort = 'newest' | 'severity';

/** Newest first (items with no time last, in the order given), or most severe first and newest within a severity. Does not change `items`. */
export function sortTickerItems(
  items: readonly TickerItem[],
  mode: TickerSort = 'newest',
): TickerItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      if (mode === 'severity' && RANK[a.item.severity] !== RANK[b.item.severity])
        return RANK[a.item.severity] - RANK[b.item.severity];
      const ta = a.item.since ?? -Infinity;
      const tb = b.item.since ?? -Infinity;
      return ta === tb ? a.index - b.index : tb - ta;
    })
    .map((x) => x.item);
}

/** The most severe severity of the items (`info` for none). */
export const worstSeverity = (items: readonly TickerItem[]): Severity =>
  items.reduce<Severity>((w, i) => (RANK[i.severity] < RANK[w] ? i.severity : w), 'info');

/** How long ago, short: `now`, `5m`, `3h`, `2d`. */
export function agoText(since: number | undefined, now: number): string {
  if (since === undefined) return '';
  const s = Math.max(0, Math.round((now - since) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
