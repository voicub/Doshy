import { injectable } from 'inversify';
import { asJson, request, sendJson } from '@/core/services/db/db-http.utils';
import { withBase } from '@/core/utils/base-path.utils';
import type { IBackupClient } from '@/features/backup/domain/backup.http.repository.interface';
import type {
  BackupEstimate,
  BackupPart,
  BackupPreview,
  BackupResult,
  ImportMode,
} from '@/features/backup/domain/backup.model';

const URL_BASE = '/api/backup';
/** A whole library going up over a slow link: far longer than a normal call, and the server checks the zip before it answers. */
const UPLOAD_TIMEOUT_MS = 30 * 60 * 1000;

/** Typed calls to /api/backup/* (docs/backup.md). Errors are dbApi's: `NetError` (wait and try again, also a 429), `ApiError` (the server said no). */
@injectable()
export class BackupHttpRepository implements IBackupClient {
  async estimate(): Promise<BackupEstimate> {
    return (await asJson<{ estimate: BackupEstimate }>(`${URL_BASE}/estimate`)).estimate;
  }

  exportUrl(include: readonly BackupPart[]): string {
    return withBase(`${URL_BASE}/export?include=${include.join(',')}`);
  }

  async preview(file: File): Promise<BackupPreview> {
    const init: RequestInit = {
      method: 'POST',
      headers: { 'content-type': 'application/zip' },
      body: file, // streamed by the browser: never read into memory here
    };
    return (
      await asJson<{ preview: BackupPreview }>(
        `${URL_BASE}/import?step=preview`,
        init,
        UPLOAD_TIMEOUT_MS,
      )
    ).preview;
  }

  async apply(stageId: string, mode: ImportMode): Promise<BackupResult> {
    return (
      await asJson<{ result: BackupResult }>(
        `${URL_BASE}/import?step=apply`,
        sendJson('POST', { stageId, mode }),
        UPLOAD_TIMEOUT_MS,
      )
    ).result;
  }

  async discard(stageId: string): Promise<void> {
    await request(`${URL_BASE}/import?step=discard`, sendJson('POST', { stageId }));
  }
}
