import { isRecord } from '@/core/utils/guards.utils';
import { badRequest, isCount } from '@/core/services/db/validate.utils';
import { checkPlan } from '@/features/plans/domain/plan-doc.utils';
import type { PlanInput } from '@/features/plans/domain/dashboard-input.utils';
import type { WorkingPlan } from '@/features/plans/domain/plans.repository.interface';

export type PlanBody = PlanInput & { baseRev: number; overwrite: boolean };

/** The working plan as the clients read it. The stored plan text is embedded as is (no parse and re-stringify of megabytes). */
export const planText = (p: WorkingPlan) =>
  `{"rev":${p.rev},"updatedAt":${p.updatedAt},"format":${p.format},"plan":${p.json}}`;

/** Check a PUT body `{ plan, baseRev, format, overwrite? }` and return what `putPlan` needs. The plan itself must look like a plan (the four lists). */
export function parsePlanBody(body: unknown): PlanBody {
  if (!isRecord(body)) throw badRequest('That is not a plan the server can keep.');
  const plan = checkPlan(body.plan);
  if (!isCount(body.baseRev, Number.MAX_SAFE_INTEGER) || !isCount(body.format, 1_000_000))
    throw badRequest('The plan is missing its revision details.');
  return {
    ...plan,
    baseRev: body.baseRev,
    format: body.format,
    overwrite: body.overwrite === true,
  };
}

/**
 * Keep a plan that is NOT the working plan as a saved version (a plan a device is about to lose, say). The working plan is untouched.
 * Body `{ label?, plan?, format? }`: without `plan` it is "Save version now".
 */
export function parseVersionBody(body: unknown): { label: unknown; plan: PlanInput | null } {
  if (!isRecord(body)) throw badRequest('Expected an object.');
  if (body.plan === undefined) return { label: body.label, plan: null };
  if (!isCount(body.format, 1_000_000)) throw badRequest('The plan is missing its format.');
  return { label: body.label, plan: { ...checkPlan(body.plan), format: body.format } };
}

/** Body `{ id }`: the version to restore. */
export function parseRestoreBody(body: unknown): number {
  if (!isRecord(body) || !isCount(body.id, Number.MAX_SAFE_INTEGER))
    throw badRequest('Say which version to restore.');
  return body.id;
}
