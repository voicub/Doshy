import type {
  BackupEstimate,
  BackupPart,
  BackupPreview,
  BackupResult,
  ImportMode,
} from './backup.model';

/**
 * The browser's door to /api/backup/* (docs/backup.md). Refusals are `ApiError` / `NetError` from src/core/services/db/db-http.utils.ts
 * (a message fit to show). The export is a plain download: `exportUrl` is an address for a link, already prefixed for Home Assistant's ingress.
 */
export interface IBackupClient {
  /** `GET /api/backup/estimate` */
  estimate(): Promise<BackupEstimate>;
  /** `/api/backup/export?include=...` as the address of a download link. */
  exportUrl(include: readonly BackupPart[]): string;
  /** `POST /api/backup/import?step=preview`: the zip is the request body (nothing is read into memory here); the answer says what Apply would do. */
  preview(file: File): Promise<BackupPreview>;
  /** `POST /api/backup/import?step=apply` for an uploaded bundle. */
  apply(stageId: string, mode: ImportMode): Promise<BackupResult>;
  /** `POST /api/backup/import?step=discard`: forget an uploaded bundle (best effort: it also expires on its own). */
  discard(stageId: string): Promise<void>;
}
