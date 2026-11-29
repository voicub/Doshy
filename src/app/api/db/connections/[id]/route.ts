import { getInjection } from '@/core/di/container.server';
import '@/features/homes/domain/homes.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MAX_HOME_BODY } from '@/features/homes/domain/homes.constants';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import type { IHomesUseCase } from '@/features/homes/domain/homes.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  homes: getInjection<IHomesUseCase>(HOMES_TYPES.HomesUseCase),
});

/** Rename a home, move it to another address, or give it a new token: `{ name?, url?, token? }` -> `{ home }`. A new address needs the token again. */
export function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { http, homes } = services();
  return http.handle(req, { connect: true }, async (scope) => {
    homes.assertEditable();
    const body = await http.readJson(req, MAX_HOME_BODY);
    return http.reply({ home: await homes.update(scope, (await ctx.params).id, body) });
  });
}

/** Remove a home. 409 `in_use` while plans show it, unless `?movePlans=1`: then they show the main home instead. Deleting a home deletes its stored token. */
export function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { http, homes } = services();
  return http.handle(req, { write: true }, async (scope) => {
    homes.remove(
      scope,
      (await ctx.params).id,
      new URL(req.url).searchParams.get('movePlans') === '1',
    );
    return http.reply({ ok: true });
  });
}
