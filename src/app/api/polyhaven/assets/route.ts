import { getInjection } from '@/core/di/container.server';
import '@/features/polyhaven/domain/polyhaven.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * One page of Poly Haven's listing: `GET /api/polyhaven/assets?t=hdris|textures|models&q=&f=<chip id>&page=0&limit=48`. The full listing (about 1 MB a type) is
 * fetched at most every 6 hours by the server and searched there, so the browser only ever receives a page. Answers `{ items, total, page, limit }`.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const polyHaven = getInjection<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase);
  const p = new URL(req.url).searchParams;
  const r = await polyHaven.assets(
    p.get('t'),
    p.get('q'),
    p.get('f'),
    p.get('page'),
    p.get('limit'),
  );
  return r.ok ? http.reply(r.value) : http.reply(r.body, r.status);
}
