import type { IBackupClient } from '@/features/backup/domain/backup.http.repository.interface';
import type {
  BackupEstimate,
  BackupPart,
  BackupPreview,
  BackupResult,
  ImportMode,
} from '@/features/backup/domain/backup.model';
import { FakeBase } from '@test/support/fake-base';
import { makeEstimate, makePreview, makeResult } from './backup.fixture';

/** In-memory `IBackupClient`: answers the fixtures unless a test sets another answer or queues a failure. */
export class FakeBackupClient extends FakeBase<keyof IBackupClient> implements IBackupClient {
  estimateAnswer: BackupEstimate = makeEstimate();
  previewAnswer: BackupPreview = makePreview();
  resultAnswer: BackupResult = makeResult();

  async estimate(): Promise<BackupEstimate> {
    await this.enter('estimate', []);
    return this.estimateAnswer;
  }

  exportUrl(include: readonly BackupPart[]): string {
    this.record('exportUrl', [include]);
    return `/api/backup/export?include=${include.join(',')}`;
  }

  async preview(file: File): Promise<BackupPreview> {
    await this.enter('preview', [file]);
    return this.previewAnswer;
  }

  async apply(stageId: string, mode: ImportMode): Promise<BackupResult> {
    await this.enter('apply', [stageId, mode]);
    return { ...this.resultAnswer, mode };
  }

  async discard(stageId: string): Promise<void> {
    await this.enter('discard', [stageId]);
  }
}
