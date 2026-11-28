import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteCityRepository } from '@/features/site/data/site-city.repository';
import { CITY_TTL_MS } from '@/features/site/domain/site-city.model';

const GZ = gzipSync('# a city\nf 1 2 3\n');
const plain = (b: Uint8Array | undefined) => b && Array.from(b);

let dir: string;
let repo: SiteCityRepository;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'doshy-city-repo-'));
  vi.stubEnv('HOUSEY_SITE_CACHE', dir);
  repo = new SiteCityRepository();
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const folder = () => join(dir, 'city');
const age = async (file: string, ms: number) => {
  const old = new Date(Date.now() - ms);
  await utimes(join(folder(), file), old, old);
};

describe('SiteCityRepository', () => {
  it('keeps the bytes in <cache>/city/<key>.obj.gz and reads them back', async () => {
    await repo.write('v1_a', GZ);

    expect(await readdir(folder())).toEqual(['v1_a.obj.gz']);
    expect(plain(await repo.read('v1_a', Date.now()))).toEqual(plain(GZ));
  });

  it('has nothing for a key that was never stored', async () => {
    expect(await repo.read('v1_a', Date.now())).toBeUndefined();
  });

  it('serves a file up to 30 days old and not beyond', async () => {
    await repo.write('v1_a', GZ);
    await age('v1_a.obj.gz', CITY_TTL_MS - 60_000);
    expect(await repo.read('v1_a', Date.now())).toBeDefined();

    await age('v1_a.obj.gz', CITY_TTL_MS + 60_000);
    expect(await repo.read('v1_a', Date.now())).toBeUndefined();
  });

  it('treats a file that is not gzip as a miss', async () => {
    await repo.write('v1_a', GZ);
    await writeFile(join(folder(), 'v1_a.obj.gz'), 'garbage');

    expect(await repo.read('v1_a', Date.now())).toBeUndefined();
  });

  it('writes over a bad file and leaves no temporary file behind', async () => {
    await repo.write('v1_a', GZ);
    await writeFile(join(folder(), 'v1_a.obj.gz'), 'garbage');

    await repo.write('v1_a', GZ);

    expect(plain(await repo.read('v1_a', Date.now()))).toEqual(plain(GZ));
    expect(await readdir(folder())).toEqual(['v1_a.obj.gz']);
  });

  it('deletes the oldest files that would push the folder over the cap, keeping the new one', async () => {
    await repo.write('v1_old', GZ);
    await age('v1_old.obj.gz', 3600_000);
    const size = (await stat(join(folder(), 'v1_old.obj.gz'))).size;
    repo.capBytes = size + size / 2;

    await repo.write('v1_new', GZ);

    expect(await readdir(folder())).toEqual(['v1_new.obj.gz']);
  });

  it('only counts and deletes files of its own kind', async () => {
    await repo.write('v1_a', GZ);
    await writeFile(join(folder(), 'notes.txt'), 'keep me');
    repo.capBytes = 1;

    await repo.write('v1_b', GZ);

    expect((await readdir(folder())).sort()).toEqual(['notes.txt', 'v1_b.obj.gz']);
  });
});
