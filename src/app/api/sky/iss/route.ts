import { getInjection } from '@/core/di/container.server';
import '@/features/sky/domain/sky.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IIssUseCase } from '@/features/sky/domain/iss.usecase.interface';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * `GET /api/sky/iss` answers `{ fix, prevFix, fetchedAt }` (the station's position now and 30 seconds earlier, see src/features/sky/domain/iss.utils.ts for the fields), or `{ disabled: true }` when
 * this server may not download from the internet (DOSHY_EXTERNAL_DATA=0), or `{ unavailable: true }` when the position service cannot be reached. Always 200 with a tiny body
 * unless the request is not from this dashboard (403). Many browsers share one upstream request every 10 seconds.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  return http.reply(await getInjection<IIssUseCase>(SKY_TYPES.IssUseCase).current());
}
