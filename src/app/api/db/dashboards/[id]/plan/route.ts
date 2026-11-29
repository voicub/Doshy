import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_PLAN_BYTES } from '@/features/plans/domain/plan-doc.utils';
import { planText } from '@/features/plans/domain/plan-input.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  plans: getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase),
});

/**
 * The plan's working plan: `{ rev, updatedAt, format, plan }`, or `{ rev: 0, plan: null }` when it has none yet. 404 when the plan does not exist (any more).
 * With `?since=<rev>` and nothing newer, only `{ rev, unchanged: true }` comes back (cheap to poll).
 */
export function GET(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, {}, async (scope) => {
    const id = parseDashboardId((await ctx.params).id);
    const read = plans.readPlan(scope, id, new URL(req.url).searchParams.get('since'));
    if (read.kind === 'unchanged') return http.reply({ rev: read.rev, unchanged: true });
    if (read.kind === 'empty') return http.reply({ rev: 0, plan: null });
    return http.replyRaw(planText(read.plan));
  });
}

/**
 * Body `{ plan, baseRev, format, overwrite? }`. `baseRev` is the revision the caller last saw (0 = none). 200 `{ rev, updatedAt, changed }` when it
 * was the latest; 409 `{ error, code: "conflict", server: { rev, updatedAt, format, plan } }` when someone saved in between (nothing is written).
 */
export function PUT(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseDashboardId((await ctx.params).id);
    const r = plans.savePlan(scope, id, await http.readJson(req, MAX_PLAN_BYTES + 4096));
    if (r.ok) return http.reply({ rev: r.rev, updatedAt: r.updatedAt, changed: r.changed });
    return http.replyRaw(
      `{"error":"Someone saved a newer version of this plan first.","code":"conflict","server":${r.server ? planText(r.server) : 'null'}}`,
      409,
    );
  });
}
