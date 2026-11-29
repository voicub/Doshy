import { isRecord } from '@/core/utils/guards.utils';

/** One of Doshy's automations (id starting `doshy_`) as `GET /api/ha/automation` lists it. */
export type DoshyAutomation = {
  id: string;
  entity: string;
  name: string;
  summary: string;
  enabled: boolean;
  lastTriggered: string | null;
};

/** Doshy's automations and the notification services a recipe may pick (`notify.mobile_app_phone`). */
export type AutomationList = { automations: DoshyAutomation[]; notify: string[] };

/** What the server answers for an automation request: the HTTP status and the JSON body, shaped by the use case. */
export type AutomationReply = { status: number; body: Record<string, unknown> };

/** The automations of a reply, dropping what is malformed. */
export const asAutomations = (v: unknown): DoshyAutomation[] =>
  Array.isArray(v)
    ? v.flatMap((a) =>
        isRecord(a) &&
        typeof a.id === 'string' &&
        typeof a.entity === 'string' &&
        typeof a.name === 'string' &&
        typeof a.summary === 'string'
          ? [
              {
                id: a.id,
                entity: a.entity,
                name: a.name,
                summary: a.summary,
                enabled: a.enabled === true,
                lastTriggered: typeof a.lastTriggered === 'string' ? a.lastTriggered : null,
              },
            ]
          : [],
      )
    : [];

/** The list a reply body carries, cleaned. */
export function asAutomationList(body: unknown): AutomationList {
  const notify =
    isRecord(body) && Array.isArray(body.notify)
      ? body.notify.filter((n): n is string => typeof n === 'string')
      : [];
  return { automations: asAutomations(isRecord(body) ? body.automations : undefined), notify };
}
