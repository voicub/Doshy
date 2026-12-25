import { getInjection } from '@/core/di/container.server';
import '@/features/backup/domain/backup.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import type { IBackupExportUseCase } from '@/features/backup/domain/backup.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What each part of a backup would weigh right now (docs/backup.md): sizes from the database, no plan or file is read. */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const backup = getInjection<IBackupExportUseCase>(BACKUP_TYPES.ExportUseCase);
  return http.handle(req, { write: true }, (scope) =>
    http.reply({ estimate: backup.estimate(scope) }),
  );
}
