import { getInjection } from '@/core/di/container.server';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { contentType, readBody } from '@/core/services/http/http.utils';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_THUMB_BYTES } from '@/features/plans/domain/plans.constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  plans: getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase),
});

/**
 * The plan's thumbnail (WebP). `?v=<thumbRev>` (from the list) pins the URL to that exact image, so it may be cached for a year; without it the
 * browser revalidates. 404 when the plan has no thumbnail yet (the UI shows an icon tile).
 */
export function GET(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, {}, async (scope) => {
    const thumb = plans.thumb(scope, parseDashboardId((await ctx.params).id));
    const pinned = new URL(req.url).searchParams.get('v') === String(thumb.rev);
    return bytesResponse(thumb.data, {
      headers: {
        'content-type': 'image/webp',
        'cache-control': pinned ? 'private, max-age=31536000, immutable' : 'private, no-cache',
        'x-content-type-options': 'nosniff',
      },
    });
  });
}

/** Body: the WebP bytes (at most 64 KB, sent as image/webp). `{ thumbRev }`. */
export function PUT(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseDashboardId((await ctx.params).id);
    contentType(req, ['image/webp']);
    return http.reply({
      thumbRev: plans.setThumb(scope, id, await readBody(req, MAX_THUMB_BYTES + 1)),
    });
  });
}
