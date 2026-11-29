import { getInjection } from '@/core/di/container.server';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseAdminUseCase } from '@/core/services/db/database-admin.usecase.interface';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY = 1024 * 1024;

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  admin: getInjection<IDatabaseAdminUseCase>(DB_TYPES.AdminUseCase),
});

/** Every setting in one read: `{ settings: { [key]: { value, updatedAt } } }`. */
export function GET(req: Request) {
  const { http, admin } = services();
  return http.handle(req, {}, (scope) => http.reply({ settings: admin.settings(scope) }));
}

/** Body `{ settings: { [key]: value } }`: set many keys at once (all or nothing). */
export function PUT(req: Request) {
  const { http, admin } = services();
  return http.handle(req, { write: true }, async (scope) =>
    http.reply({ changed: admin.saveSettings(scope, await http.readJson(req, MAX_BODY)) }),
  );
}
