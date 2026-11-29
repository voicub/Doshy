import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IGuestAccessUseCase } from '@/features/guests/domain/guest-access.usecase.interface';
import type { IGuestHttpService } from '@/features/guests/domain/guest-http.service.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A 3D model file used by a custom piece of this link's plan. Nothing else in the database can be reached through here. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const http = getInjection<IGuestHttpService>(GUESTS_TYPES.HttpService);
  const access = getInjection<IGuestAccessUseCase>(GUESTS_TYPES.AccessUseCase);
  return http.handle(req, async ({ scope, caller }) =>
    http.file(await access.resource(scope, token, id, caller)),
  );
}
