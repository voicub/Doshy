import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IGuestAccessUseCase } from '@/features/guests/domain/guest-access.usecase.interface';
import type { IGuestHttpService } from '@/features/guests/domain/guest-http.service.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only live states of the devices the plan is linked to (state words and numbers only), for a link made with "show live states". 404 for any other link. The home asked is the plan's own, never a request header. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const http = getInjection<IGuestHttpService>(GUESTS_TYPES.HttpService);
  const access = getInjection<IGuestAccessUseCase>(GUESTS_TYPES.AccessUseCase);
  return http.handle(req, async ({ scope, caller }) =>
    http.json({ states: await access.states(scope, token, caller) }),
  );
}
