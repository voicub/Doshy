import { isRecord } from '@/core/utils/guards.utils';
import { isHomeId } from '@/core/services/home-assistant/ha-connections.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { cleanText } from '@/core/services/db/text.utils';
import { badRequest, isCount } from '@/core/services/db/validate.utils';
import { checkPlan } from '@/features/plans/domain/plan-doc.utils';
import {
  COLOR_RE,
  ICON_RE,
  MAX_DESCRIPTION,
  MAX_NAME,
} from '@/features/plans/domain/plan-identity.utils';
import { MAX_DASHBOARDS } from '@/features/plans/domain/plans.constants';

export const dashboardNotFound = () =>
  new HttpError(404, 'not_found', 'That plan does not exist (any more).');

export type DashboardIdentity = {
  name?: string;
  icon?: string;
  color?: string;
  description?: string;
  /** a connection id, or null for the main home */
  haConnection?: string | null;
};
export type PlanInput = { json: string; summary: string; format: number };
export type NewDashboard = DashboardIdentity & { plan: PlanInput | null; fromId: number | null };

/** `<id>` from a URL: digits only, else 404 (it can never name a plan). */
export function parseDashboardId(raw: string): number {
  if (!/^\d{1,9}$/.test(raw)) throw dashboardNotFound();
  return Number(raw);
}

function parseIdentity(body: Record<string, unknown>): DashboardIdentity {
  const out: DashboardIdentity = {};
  if (body.name !== undefined) {
    if (typeof body.name !== 'string') throw badRequest('Give the plan a name.');
    out.name = cleanText(body.name, MAX_NAME, '');
    if (!out.name) throw badRequest('Give the plan a name.');
  }
  if (body.icon !== undefined) {
    if (typeof body.icon !== 'string' || (body.icon !== '' && !ICON_RE.test(body.icon)))
      throw badRequest('That icon is not allowed.');
    out.icon = body.icon;
  }
  if (body.color !== undefined) {
    if (typeof body.color !== 'string' || (body.color !== '' && !COLOR_RE.test(body.color)))
      throw badRequest('A colour looks like #1a2b3c.');
    out.color = body.color.toLowerCase();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string') throw badRequest('That description is not text.');
    out.description = cleanText(body.description, MAX_DESCRIPTION, '');
  }
  if (body.haConnection !== undefined) {
    if (body.haConnection === null || body.haConnection === '' || body.haConnection === 'main')
      out.haConnection = null;
    else if (isHomeId(body.haConnection)) out.haConnection = body.haConnection;
    else throw badRequest('That home is not set up (any more).');
  }
  return out;
}

/**
 * POST body: `{ name, icon?, color?, description?, plan?, format? }` (a new plan, `plan` is its first working plan) or
 * `{ fromId, name? }` (a copy of another plan's working plan; versions are not copied).
 */
export function parseCreateBody(body: unknown): NewDashboard {
  if (!isRecord(body)) throw badRequest('Expected an object.');
  const identity = parseIdentity(body);
  if (body.fromId !== undefined) {
    if (!isCount(body.fromId, Number.MAX_SAFE_INTEGER)) throw badRequest('Say which plan to copy.');
    return { ...identity, plan: null, fromId: body.fromId };
  }
  if (!identity.name) throw badRequest('Give the plan a name.');
  if (body.plan === undefined) return { ...identity, plan: null, fromId: null };
  if (!isCount(body.format, 1_000_000)) throw badRequest('The plan is missing its format.');
  return { ...identity, plan: { ...checkPlan(body.plan), format: body.format }, fromId: null };
}

/** PATCH body: any of `{ name, icon, color, description }`. */
export function parsePatchBody(body: unknown): DashboardIdentity {
  if (!isRecord(body)) throw badRequest('Expected an object.');
  const identity = parseIdentity(body);
  if (!Object.keys(identity).length) throw badRequest('Nothing to change.');
  return identity;
}

/** Body `{ id }` (make a plan the home plan). */
export function parseIdBody(body: unknown): number {
  if (!isRecord(body) || !isCount(body.id, Number.MAX_SAFE_INTEGER))
    throw badRequest('Say which plan.');
  return body.id;
}

/** Body `{ ids }`: the plans in the order they should be shown. */
export function parseOrderBody(body: unknown): number[] {
  if (
    !isRecord(body) ||
    !Array.isArray(body.ids) ||
    body.ids.length > MAX_DASHBOARDS * 2 ||
    !body.ids.every((n) => isCount(n, Number.MAX_SAFE_INTEGER))
  )
    throw badRequest('Send the plan ids in the order to show them.');
  return body.ids;
}
