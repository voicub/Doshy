import { getInjection } from '@/core/di/container.server';
import '@/features/backup/domain/backup.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { badRequest } from '@/core/services/db/validate.utils';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import { ZIP_TYPES } from '@/features/backup/domain/backup.constants';
import type { IBackupImportUseCase } from '@/features/backup/domain/backup.usecase.interface';
import { parseApplyBody, parseDiscardBody } from '@/features/backup/domain/backup-input.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SMALL_BODY = 1024;

/**
 * Import in steps (docs/backup.md): `?step=preview` takes the zip as the raw body (streamed to a temp file, never read into memory) and answers what Apply would do;
 * `?step=apply` takes `{ stageId, mode }` (`add` or `replace`) and applies the uploaded bundle in one transaction; `?step=discard` takes `{ stageId }`.
 * The zip may be up to 1.5 GB here; every other route keeps its own, smaller limit.
 */
export function POST(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const backup = getInjection<IBackupImportUseCase>(BACKUP_TYPES.ImportUseCase);
  const step = new URL(req.url).searchParams.get('step');
  return http.handle(req, { heavy: step !== 'discard', write: true }, async (scope) => {
    if (step === 'preview') {
      http.requireType(req, ZIP_TYPES);
      return http.reply({ preview: await backup.preview(scope, req.body) });
    }
    if (step === 'apply') {
      const { stageId, mode } = parseApplyBody(await http.readJson(req, SMALL_BODY));
      return http.reply({ result: backup.apply(scope, stageId, mode) });
    }
    if (step === 'discard') {
      backup.discard(parseDiscardBody(await http.readJson(req, SMALL_BODY)));
      return http.reply({ ok: true });
    }
    throw badRequest('Say which step: preview, apply or discard.');
  });
}
