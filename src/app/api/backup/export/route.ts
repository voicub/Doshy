import { getInjection } from '@/core/di/container.server';
import '@/features/backup/domain/backup.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import type { IBackupExportUseCase } from '@/features/backup/domain/backup.usecase.interface';
import { parseInclude } from '@/features/backup/domain/backup-input.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Everything in one zip (docs/backup.md): `?include=plans,pieces,models,pictures,mobile,preferences`. The zip is written to the socket as it is built, with its exact
 * length announced. Home Assistant connections, guest links and secrets are never in it.
 */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const backup = getInjection<IBackupExportUseCase>(BACKUP_TYPES.ExportUseCase);
  return http.handle(req, { heavy: true }, (scope) => {
    const include = parseInclude(new URL(req.url).searchParams.get('include'));
    const { stream, size, filename } = backup.export(scope, include);
    return new Response(stream, {
      headers: {
        'content-type': 'application/zip',
        'content-length': String(size),
        'content-disposition': `attachment; filename="${filename}"`,
        'cache-control': 'no-store',
      },
    });
  });
}
