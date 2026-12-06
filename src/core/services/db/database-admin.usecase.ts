import { createReadStream, createWriteStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';
import { inject, injectable } from 'inversify';
import { HttpError } from '@/core/services/http/http.errors';
import { checkBackupFile, snapshotToAsync } from './backup.utils';
import type { IDatabaseAdminUseCase } from './database-admin.usecase.interface';
import type { DbScope, IDatabaseService } from './database.service.interface';
import { DB_TYPES } from './db.types';
import type { IDbInfoService } from './info.service.interface';
import type { ISettingsService } from './settings.service.interface';

@injectable()
export class DatabaseAdminUseCase implements IDatabaseAdminUseCase {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(DB_TYPES.SettingsService) private readonly settingsService: ISettingsService,
    @inject(DB_TYPES.InfoService) private readonly infoService: IDbInfoService,
  ) {}

  settings(scope: DbScope) {
    return this.settingsService.get(this.database.open(scope));
  }

  saveSettings(scope: DbScope, body: unknown): number {
    if (!body || typeof body !== 'object' || !('settings' in body))
      throw new HttpError(400, 'bad_request', 'Expected { settings: { ... } }.');
    return this.settingsService.set(this.database.open(scope), body.settings);
  }

  info(scope: DbScope) {
    return this.infoService.info(this.database.open(scope));
  }

  async exportBackup(scope: DbScope): Promise<{ stream: ReadableStream; size: number }> {
    const dir = mkdtempSync(join(tmpdir(), 'housey-backup-'));
    const copy = join(dir, 'housey.db');
    try {
      await snapshotToAsync(this.database.open(scope), copy);
    } catch (e) {
      rmSync(dir, { recursive: true, force: true });
      throw e;
    }
    const size = statSync(copy).size;
    const file = createReadStream(copy);
    file.on('close', () => rmSync(dir, { recursive: true, force: true }));
    // Node's and the DOM's stream types do not unify; it is a plain byte stream either way
    return { stream: Readable.toWeb(file) as unknown as ReadableStream, size };
  }

  async importBackup(scope: DbScope, body: ReadableStream | null, maxBytes: number) {
    if (scope.test !== null)
      throw new HttpError(400, 'bad_request', 'A backup cannot be imported into a test database.'); // the swap works on the real file
    if (!body) throw new HttpError(400, 'empty', 'The file is empty.');
    const upload = join(dirname(this.database.file()), `import-${Date.now()}.tmp`);
    let seen = 0;
    const count = new Transform({
      transform(chunk: Buffer, _enc, done) {
        seen += chunk.length;
        done(
          seen > maxBytes ? new HttpError(413, 'too_big', 'That backup is too large.') : null,
          chunk,
        );
      },
    });
    try {
      await pipeline(
        Readable.fromWeb(body as unknown as NodeWebStream),
        count,
        createWriteStream(upload),
      );
      checkBackupFile(upload);
      this.database.replace(upload);
    } catch (e) {
      rmSync(upload, { force: true });
      throw e;
    }
    return this.infoService.info(this.database.open(scope)); // the old connection was closed by the swap
  }
}
