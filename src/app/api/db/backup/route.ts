import { getInjection } from '@/core/di/container.server';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseAdminUseCase } from '@/core/services/db/database-admin.usecase.interface';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MAX_TOTAL_BYTES } from '@/features/models/domain/resources.constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMPORT_BYTES = MAX_TOTAL_BYTES + 256 * 1024 * 1024; // everything the database may hold, plus its plans and versions
const BACKUP_TYPES = ['application/vnd.sqlite3', 'application/octet-stream'];

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  admin: getInjection<IDatabaseAdminUseCase>(DB_TYPES.AdminUseCase),
});

/** A consistent copy of the whole database as one file (made with SQLite's online backup in small steps, so the server keeps answering and it is safe while the dashboard is saving). */
export function GET(req: Request) {
  const { http, admin } = services();
  return http.handle(req, {}, async (scope) => {
    const { stream, size } = await admin.exportBackup(scope);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(stream, {
      headers: {
        'content-type': 'application/vnd.sqlite3',
        'content-length': String(size),
        'content-disposition': `attachment; filename="doshy-${day}.db"`,
        'cache-control': 'no-store',
      },
    });
  });
}

/**
 * Replace everything with a backup file (the raw bytes of a .db file). The file is checked first: it must be a healthy SQLite file with
 * Doshy's tables from this or an older build. The current data is kept as a safety copy in the backups folder before it is replaced.
 */
export function POST(req: Request) {
  const { http, admin } = services();
  return http.handle(req, { write: true, heavy: true }, async (scope) => {
    if (scope.test === null) http.requireType(req, BACKUP_TYPES);
    return http.reply(await admin.importBackup(scope, req.body, MAX_IMPORT_BYTES));
  });
}
