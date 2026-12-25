import { closeSync, createWriteStream, fstatSync, mkdirSync, openSync, readSync, readdirSync, rmSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebStream } from 'node:stream/web';
import { injectable } from 'inversify';
import { HttpError } from '@/core/services/http/http.errors';
import { STAGE_ID_RE, STAGE_TTL_MS } from '@/features/backup/domain/backup.constants';
import type { IBackupStage, StagedFile } from '@/features/backup/domain/backup-stage.service.interface';

const gone = () => new HttpError(404, 'gone', 'That uploaded file is no longer here. Choose it again.');

/**
 * Uploaded bundles wait in the temp folder as `<random id>.zip` (owner-only folder). The id is 128 random bits and is checked against a pattern before it is
 * ever made into a path, so a request cannot name any other file.
 */
@injectable()
export class BackupStage implements IBackupStage {
  private dir(): string {
    const dir = join(tmpdir(), 'doshy-backup-stage');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
  }

  private path(id: string): string {
    if (!STAGE_ID_RE.test(id)) throw gone();
    return join(this.dir(), `${id}.zip`);
  }

  async save(body: ReadableStream | null, max: number): Promise<{ id: string; size: number }> {
    if (!body) throw new HttpError(400, 'empty', 'The file is empty.');
    const id = randomBytes(16).toString('hex');
    const file = this.path(id);
    let size = 0;
    const count = new Transform({
      transform(chunk: Buffer, _enc, done) {
        size += chunk.length;
        done(size > max ? new HttpError(413, 'too_big', `That file is too large (${Math.round(max / 1024 / 1024)} MB at most).`) : null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(body as unknown as NodeWebStream), count, createWriteStream(file, { mode: 0o600 }));
    } catch (e) {
      rmSync(file, { force: true });
      throw e;
    }
    if (size === 0) {
      rmSync(file, { force: true });
      throw new HttpError(400, 'empty', 'The file is empty.');
    }
    setTimeout(() => this.discard(id), STAGE_TTL_MS + 1000).unref(); // a bundle nobody applies does not wait for the next import to be swept
    return { id, size };
  }

  open(id: string): StagedFile {
    const fd = (() => {
      try {
        return openSync(this.path(id), 'r');
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw gone();
      }
    })();
    return {
      size: fstatSync(fd).size,
      read: (offset, length) => {
        const buf = Buffer.allocUnsafe(length);
        let got = 0;
        while (got < length) {
          const n = readSync(fd, buf, got, length - got, offset + got);
          if (n === 0) break;
          got += n;
        }
        return got === length ? buf : buf.subarray(0, got);
      },
      close: () => closeSync(fd),
    };
  }

  discard(id: string): void {
    if (STAGE_ID_RE.test(id)) rmSync(this.path(id), { force: true });
  }

  sweep(now = Date.now()): void {
    const dir = this.dir();
    for (const name of readdirSync(dir)) {
      try {
        if (now - statSync(join(dir, name)).mtimeMs > STAGE_TTL_MS) rmSync(join(dir, name), { force: true });
      } catch {
        /* removed meanwhile */
      }
    }
  }
}
