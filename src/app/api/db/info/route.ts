import { getInjection } from '@/core/di/container.server';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseAdminUseCase } from '@/core/services/db/database-admin.usecase.interface';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Numbers for the Data panel (see `DbCoreInfo`). Also answers "is the database reachable?". */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const admin = getInjection<IDatabaseAdminUseCase>(DB_TYPES.AdminUseCase);
  return http.handle(req, {}, (scope) => http.reply(admin.info(scope)));
}
