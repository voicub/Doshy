import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IGuestLinksUseCase } from '@/features/guests/domain/guest-links.usecase.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Take a link away: its address stops working at once. */
export function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const links = getInjection<IGuestLinksUseCase>(GUESTS_TYPES.LinksUseCase);
  return http.handle(req, { write: true }, async (scope) => {
    links.revoke(scope, (await ctx.params).id);
    return http.reply({ ok: true });
  });
}
