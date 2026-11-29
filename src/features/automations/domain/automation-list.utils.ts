import {
  ALIAS_PREFIX,
  AUTOMATION_ID,
  type World,
} from '@/features/automations/domain/automations.utils';
import type { DoshyAutomation } from '@/features/automations/domain/automation.model';
import { isRecord } from '@/core/utils/guards.utils';
import { shapeStates } from '@/features/devices/domain/ha-states.utils';
import type { KnownStates } from '@/features/scenes/domain/scene-run.utils';

const MAX_LISTED = 60;
/** Services of the notify domain that are not "send this text to that phone". */
const NOT_A_TARGET = ['send_message', 'persistent_notification'];

/** What a recipe may refer to: every entity (with attributes) and the notify services that exist. */
export function worldOf(raw: readonly Record<string, unknown>[], notify: string[]): World {
  const states: KnownStates = {};
  for (const s of shapeStates(raw))
    states[s.entity_id] = { state: s.state, attributes: s.attributes };
  return { states, notify };
}

/** The `notify.<service>` targets of Home Assistant's service list. */
export function notifyTargets(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const notify = list.find((d) => isRecord(d) && d.domain === 'notify');
  const services =
    isRecord(notify) && isRecord(notify.services) ? Object.keys(notify.services) : [];
  return services
    .filter((s) => /^[a-z0-9_]+$/.test(s) && !NOT_A_TARGET.includes(s))
    .map((s) => `notify.${s}`);
}

/** A text attribute of a raw state, or null. */
export const attrText = (e: Record<string, unknown>, key: string): string | null => {
  const a = e.attributes;
  const v = isRecord(a) ? a[key] : undefined;
  return typeof v === 'string' ? v : null;
};

const isAutomation = (e: Record<string, unknown>): boolean =>
  typeof e.entity_id === 'string' && e.entity_id.startsWith('automation.');

/** The raw states of Doshy's own automations (ids starting `doshy_`), at most 60. */
export const doshyAutomationStates = (
  raw: readonly Record<string, unknown>[],
): Record<string, unknown>[] =>
  raw
    .filter((e) => isAutomation(e) && AUTOMATION_ID.test(attrText(e, 'id') ?? ''))
    .slice(0, MAX_LISTED);

/** One list row from the raw state and the stored config (null when it could not be read: the name stands in for the summary). */
export function automationRow(e: Record<string, unknown>, cfg: unknown): DoshyAutomation {
  const id = attrText(e, 'id') ?? '';
  const name = attrText(e, 'friendly_name') ?? id;
  const summary =
    isRecord(cfg) && typeof cfg.description === 'string'
      ? cfg.description.replace(/\. Made by Doshy.*$/, '')
      : name.replace(ALIAS_PREFIX, '');
  return {
    id,
    entity: String(e.entity_id),
    name,
    summary,
    enabled: e.state === 'on',
    lastTriggered: attrText(e, 'last_triggered'),
  };
}

/** The entity of the automation with this id (found by id, not by name): null when there is none. */
export function entityOfAutomation(
  raw: readonly Record<string, unknown>[],
  id: string,
): string | null {
  const e = raw.find((s) => isAutomation(s) && attrText(s, 'id') === id);
  return typeof e?.entity_id === 'string' ? e.entity_id : null;
}
