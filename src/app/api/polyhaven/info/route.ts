import { getInjection } from '@/core/di/container.server';
import '@/features/polyhaven/domain/polyhaven.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One asset's details and its credit line: `GET /api/polyhaven/info?t=models&id=ArmChair_01`. Answers `{ item, credit }`; 404 for an id Poly Haven does not list. */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const polyHaven = getInjection<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase);
  const p = new URL(req.url).searchParams;
  const r = await polyHaven.info(p.get('t'), p.get('id'));
  return r.ok ? http.reply(r.value) : http.reply(r.body, r.status);
}
