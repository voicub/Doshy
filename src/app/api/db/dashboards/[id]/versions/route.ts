import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_PLAN_BYTES } from '@/features/plans/domain/plan-doc.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  plans: getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase),
});

/** Saved versions of this plan, newest first: `{ versions: [{ id, label, manual, rev, savedAt, changedAt, bytes, summary }] }`. An empty label means an automatic one. */
export function GET(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, {}, async (scope) =>
    http.reply({ versions: plans.versions(scope, parseDashboardId((await ctx.params).id)) }),
  );
}

/** "Save version now". Body `{ label? }`. With `{ label, plan, format }` that plan (not the working one) is kept as the version. */
export function POST(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseDashboardId((await ctx.params).id);
    return http.reply(
      { version: plans.saveVersion(scope, id, await http.readJson(req, MAX_PLAN_BYTES + 4096)) },
      201,
    );
  });
}
