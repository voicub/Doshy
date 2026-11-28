// Runs Vectiler (a native CLI, Nextzen vector tiles in, OBJ out) safely: no shell, a minimal environment, capped output, its own temporary folder.
// The child's output is never passed on and the API key never reaches a message or a log. Node only (child_process, fs).
import { inject, injectable } from 'inversify';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { errorMessage } from '@/core/utils/guards.utils';
import type { ISiteCityGateway } from '@/features/site/domain/site-city.gateway.interface';
import {
  CITY_FAILURES,
  childEnv,
  cityError,
  cityTileRange,
  explainRun,
  redact,
  vectilerArgs,
  type CityQuery,
  type RunResult,
} from '@/features/site/domain/site-city.utils';

const gzipAsync = promisify(gzip);

const RUN_TIMEOUT_MS = 120_000;
const MAX_STDIO_BYTES = 1024 * 1024;
const MAX_OBJ_BYTES = 80 * 1024 * 1024;

export type SpawnOptions = { cwd: string; env: Record<string, string>; timeoutMs: number };
/** Runs `file` (no shell) and resolves with how it ended; rejects with an error whose `code` is "ENOENT" when the program does not exist. */
export type SpawnFn = (file: string, args: string[], opts: SpawnOptions) => Promise<RunResult>;

/** Real spawn. The child's output is capped and discarded beyond that; the original error (whose message holds the command line, so the key) is never passed on. */
const execSpawn: SpawnFn = (file, args, opts) => {
  const { promise, resolve, reject } = Promise.withResolvers<RunResult>();
  // The cast is only for Next's ProcessEnv typing, which insists on a NODE_ENV key; the child is a native tool that never reads it.
  const env = opts.env as NodeJS.ProcessEnv;
  execFile(
    file,
    args,
    {
      cwd: opts.cwd,
      env,
      timeout: opts.timeoutMs,
      killSignal: 'SIGKILL',
      maxBuffer: MAX_STDIO_BYTES,
      encoding: 'utf8',
    },
    (err, stdout) => {
      if (!err) return resolve({ code: 0, signal: null, timedOut: false, stdout });
      if (err.code === 'ENOENT')
        return reject(Object.assign(new Error('not installed'), { code: 'ENOENT' }));
      const overflow = err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
      resolve({
        code: typeof err.code === 'number' ? err.code : null,
        signal: err.signal ?? null,
        timedOut: err.killed === true && !overflow,
        stdout: typeof stdout === 'string' ? stdout : '',
      });
    },
  );
  return promise;
};

@injectable()
export class SiteCityGateway implements ISiteCityGateway {
  /** How a program is run: a test replaces it, so no real Vectiler is needed. */
  spawn: SpawnFn = execSpawn;
  /** Where the temporary working folder is made (default: the OS temp folder) and how long a run may take; fields so a test can change them. */
  tmpRoot: string | undefined;
  timeoutMs = RUN_TIMEOUT_MS;

  constructor(@inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService) {}

  async run(q: CityQuery, apiKey: string): Promise<Uint8Array> {
    const range = cityTileRange(q.lat, q.lon, q.tiles);
    const dir = await mkdtemp(join(this.tmpRoot ?? tmpdir(), 'vectiler-'));
    try {
      const program = process.env.VECTILER_PATH?.trim() || 'vectiler';
      let run: RunResult;
      try {
        run = await this.spawn(program, vectilerArgs(range, q, apiKey), {
          cwd: dir,
          env: childEnv(process.env, dir),
          timeoutMs: this.timeoutMs,
        });
      } catch (e) {
        if (e instanceof Error && 'code' in e && e.code === 'ENOENT')
          throw cityError(CITY_FAILURES.notInstalled);
        throw new Error(redact(errorMessage(e), apiKey));
      }
      const failure = explainRun(run);
      if (failure) {
        this.logger.error(`site city: ${failure.message} (exit ${run.code ?? run.signal ?? 'none'})`);
        throw cityError(failure);
      }
      const out = join(dir, 'out.obj');
      const size = (await stat(out).catch(() => null))?.size;
      if (size === undefined || size === 0) throw cityError(CITY_FAILURES.noData);
      if (size > MAX_OBJ_BYTES) throw cityError(CITY_FAILURES.tooBig);
      const obj = await readFile(out);
      // A face line starts a line; the first line is Vectiler's comment, so a leading "f " cannot be missed.
      if (!obj.includes('\nf ')) throw cityError(CITY_FAILURES.noData);
      return await gzipAsync(obj, { level: 6 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
