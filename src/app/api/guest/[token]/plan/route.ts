import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IGuestAccessUseCase } from '@/features/guests/domain/guest-access.usecase.interface';
import type { IGuestHttpService } from '@/features/guests/domain/guest-http.service.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The plan this link shares, stripped of everything private (src/features/guests/domain/guest-plan.utils.ts), with the custom pieces and model files it uses. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const http = getInjection<IGuestHttpService>(GUESTS_TYPES.HttpService);
  const access = getInjection<IGuestAccessUseCase>(GUESTS_TYPES.AccessUseCase);
  return http.handle(req, async ({ scope, caller }) =>
    http.jsonText(await access.plan(scope, token, caller)),
  );
}
