import { mkdir, mkdtemp, readdir, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteCityGateway, type SpawnFn, type SpawnOptions } from '@/features/site/data/site-city.gateway';
import { SiteError } from '@/features/site/domain/site.errors';
import type { CityQuery, RunResult } from '@/features/site/domain/site-city.utils';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { CITY_OBJ } from '@test/features/site/domain/site-city.gateway.fake';

const KEY = 'sekret123KEY';
const STDOUT = `Using API key ${KEY}\nURL request: https://tile.nextzen.org/t.json?api_key=${KEY}\nSaved obj file: out.obj\nTriangles: 1\n`;
const CLEAN: RunResult = { code: 0, signal: null, timedOut: false, stdout: STDOUT };
const QUERY: CityQuery = { lat: 45.75, lon: 4.85, tiles: 3, terrain: false, roads: true, fresh: false };

let root: string;
let tmpRoot: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'city-gateway-'));
  tmpRoot = join(root, 'tmp');
  await mkdir(tmpRoot);
});
afterAll(() => rm(root, { recursive: true, force: true }));

beforeEach(() => {
  vi.stubEnv('PATH', '/usr/bin');
  vi.stubEnv('HA_TOKEN', 'ha-secret');
  for (const name of ['SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE', 'VECTILER_PATH']) vi.stubEnv(name, '');
});

type Call = { file: string; args: string[]; opts: SpawnOptions };

/** A gateway whose "Vectiler" runs `write` in its working folder and ends as `result` says. */
function setup(write: (cwd: string) => Promise<void> = (cwd) => writeFile(join(cwd, 'out.obj'), CITY_OBJ), result: RunResult = CLEAN) {
  const logger = new FakeLoggerService();
  const gateway = new SiteCityGateway(logger);
  const calls: Call[] = [];
  const spawn: SpawnFn = async (file, args, opts) => {
    calls.push({ file, args, opts });
    await write(opts.cwd);
    return result;
  };
  gateway.spawn = spawn;
  gateway.tmpRoot = tmpRoot;
  return { gateway, logger, calls };
}

const leftovers = () => readdir(tmpRoot);
const sentence = (e: unknown) => (e instanceof SiteError ? { status: e.status, message: e.message } : e);

describe('SiteCityGateway: a good run', () => {
  it('answers the gzip of out.obj and removes the temporary folder', async () => {
    const { gateway, calls } = setup();

    const gz = await gateway.run(QUERY, KEY);

    expect(gunzipSync(gz).toString()).toBe(CITY_OBJ);
    expect(calls).toHaveLength(1);
    expect(await leftovers()).toEqual([]);
  });

  it('gives the child its key as the argument, a clean environment, its own folder and the timeout', async () => {
    const { gateway, calls } = setup();

    await gateway.run(QUERY, KEY);

    const [{ opts, args }] = calls;
    expect(Object.keys(opts.env).sort()).toEqual(['HOME', 'PATH']);
    expect(opts.env.HOME).toBe(opts.cwd);
    expect(opts.cwd.startsWith(tmpRoot)).toBe(true);
    expect(args[args.indexOf('--apikey') + 1]).toBe(KEY);
    expect(JSON.stringify(opts.env)).not.toContain('ha-secret');
    expect(opts.timeoutMs).toBe(120_000);
  });

  it('runs VECTILER_PATH when set, else vectiler from the PATH', async () => {
    const a = setup();
    const b = setup();
    vi.stubEnv('VECTILER_PATH', '/opt/v/vectiler');
    await a.gateway.run(QUERY, KEY);
    vi.stubEnv('VECTILER_PATH', '');
    await b.gateway.run(QUERY, KEY);

    expect(a.calls[0].file).toBe('/opt/v/vectiler');
    expect(b.calls[0].file).toBe('vectiler');
  });
});

describe('SiteCityGateway: a run that fails', () => {
  it('says plainly that the program is not installed, without the key', async () => {
    const { gateway } = setup();
    gateway.spawn = async () => {
      throw Object.assign(new Error(`spawn vectiler ENOENT --apikey ${KEY}`), { code: 'ENOENT' });
    };

    const error = await gateway.run(QUERY, KEY).catch((e: unknown) => e);

    expect(sentence(error)).toMatchObject({ status: 503, message: expect.stringMatching(/not installed/) });
    expect((error as Error).message).not.toContain(KEY);
    expect(await leftovers()).toEqual([]);
  });

  it('says the same when the real program does not exist', async () => {
    const gateway = new SiteCityGateway(new FakeLoggerService());
    gateway.tmpRoot = tmpRoot;
    vi.stubEnv('VECTILER_PATH', join(root, 'no-such-vectiler'));

    expect(sentence(await gateway.run(QUERY, KEY).catch((e: unknown) => e))).toMatchObject({
      status: 503,
      message: expect.stringMatching(/not installed/),
    });
    expect(await leftovers()).toEqual([]);
  });

  it('answers a 504 for a run that timed out and leaves nothing behind', async () => {
    const { gateway } = setup(undefined, { code: null, signal: 'SIGKILL', timedOut: true, stdout: STDOUT });

    expect(sentence(await gateway.run(QUERY, KEY).catch((e: unknown) => e))).toMatchObject({ status: 504 });
    expect(await leftovers()).toEqual([]);
  });

  it('passes the changed timeout on to the child', async () => {
    const { gateway, calls } = setup();
    gateway.timeoutMs = 5_000;

    await gateway.run(QUERY, KEY);

    expect(calls[0].opts.timeoutMs).toBe(5_000);
  });

  it.each([
    ['a crash', { code: 3, signal: null, timedOut: false, stdout: STDOUT }],
    ['no network', { code: 0, signal: null, timedOut: false, stdout: `${STDOUT}URL request: https://t?api_key=${KEY} -- Failure: Couldn't resolve host name\n` }],
    ['a rejected key', { code: 0, signal: null, timedOut: false, stdout: `${STDOUT}ERROR: GeoJSON missing 'features' member\n` }],
  ] satisfies [string, RunResult][])('answers a 502 for %s and never leaks the child text or the key', async (_name, result) => {
    const { gateway, logger } = setup(undefined, result);

    const error = await gateway.run(QUERY, KEY).catch((e: unknown) => e);

    expect(sentence(error)).toMatchObject({ status: 502 });
    expect((error as Error).message).not.toContain(KEY);
    expect((error as Error).message).not.toMatch(/api_key|Using API key/);
    expect(JSON.stringify(logger.entries)).not.toContain(KEY);
    expect(logger.of('error')).toHaveLength(1);
    expect(logger.of('error')[0].message).toMatch(/^site city: .* \(exit /);
    expect(await leftovers()).toEqual([]);
  });

  it('turns an unexpected spawn error into a plain error whose text has no key', async () => {
    const { gateway } = setup();
    gateway.spawn = async () => {
      throw new Error(`Command failed: vectiler --apikey ${KEY} api_key=${KEY}`);
    };

    const error = await gateway.run(QUERY, KEY).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(SiteError);
    expect((error as Error).message).not.toContain(KEY);
    expect((error as Error).message).toBe('Command failed: vectiler --apikey *** api_key=***');
    expect(await leftovers()).toEqual([]);
  });
});

describe('SiteCityGateway: the OBJ', () => {
  it('refuses an OBJ over 80 MB before reading it', async () => {
    const { gateway } = setup(async (cwd) => {
      const f = join(cwd, 'out.obj');
      await writeFile(f, 'x');
      await truncate(f, 80 * 1024 * 1024 + 1); // sparse: no real 80 MB is written
    });

    expect(sentence(await gateway.run(QUERY, KEY).catch((e: unknown) => e))).toMatchObject({
      status: 502,
      message: expect.stringMatching(/too detailed/),
    });
    expect(await leftovers()).toEqual([]);
  });

  it('answers no data (404) for an OBJ with no face line', async () => {
    const { gateway } = setup((cwd) => writeFile(join(cwd, 'out.obj'), '# header\nv 0 0 0\n'));

    expect(sentence(await gateway.run(QUERY, KEY).catch((e: unknown) => e))).toMatchObject({ status: 404 });
    expect(await leftovers()).toEqual([]);
  });

  it('answers no data (404) when there is no OBJ or an empty one', async () => {
    for (const write of [async () => {}, (cwd: string) => writeFile(join(cwd, 'out.obj'), '')]) {
      const { gateway } = setup(write);

      expect(sentence(await gateway.run(QUERY, KEY).catch((e: unknown) => e))).toMatchObject({ status: 404 });
    }
    expect(await leftovers()).toEqual([]);
  });
});
