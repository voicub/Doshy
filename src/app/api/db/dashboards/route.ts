import { createHash } from 'node:crypto';
import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { MAX_PLAN_BYTES } from '@/features/plans/domain/plan-doc.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  plans: getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase),
});

/**
 * Every plan that is not deleted, in the owner's order, with what the switcher and manager show (never a plan's text):
 * `{ defaultId, dashboards: [{ id, name, icon, color, description, sort, createdAt, updatedAt, thumbRev, rev, format, bytes, summary }] }`.
 * Carries an ETag: a poll that finds nothing changed gets an empty 304.
 */
export function GET(req: Request) {
  const { http, plans } = services();
  return http.handle(req, {}, (scope) => {
    const text = JSON.stringify(plans.list(scope));
    const etag = `"${createHash('sha1').update(text).digest('base64url')}"`;
    if (req.headers.get('if-none-match') === etag)
      return new Response(null, { status: 304, headers: { etag, 'cache-control': 'no-store' } });
    return new Response(text, {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store', etag },
    });
  });
}

/**
 * Create a plan: `{ name, icon?, color?, description?, plan?, format? }` (blank, template or imported: `plan` is its first working plan) or
 * `{ fromId, name? }` (a copy of another plan's working plan). 201 `{ dashboard }`; 409 `name_taken`, `too_many` (24 plans).
 */
export function POST(req: Request) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) =>
    http.reply(
      { dashboard: plans.create(scope, await http.readJson(req, MAX_PLAN_BYTES + 4096)) },
      201,
    ),
  );
}
