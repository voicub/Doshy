import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteOvertureRepository } from '@/features/site/data/site-overture.repository';
import { OVERTURE_TTL_MS } from '@/features/site/domain/site-overture.constants';
import { ARCHIVE_URL, RELEASE } from '@test/features/site/domain/site-overture-upstream.fixture';

const TILE = { z: 14, x: 8187, y: 5448 };
const OTHER = { z: 14, x: 8188, y: 5448 };
const BYTES = new TextEncoder().encode('tile bytes of a building tile');
/** gunzip hands back a Buffer: compare plain numbers. */
const plain = (b: Uint8Array | undefined) => b && Array.from(b);

let dir: string;
let repo: SiteOvertureRepository;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'doshy-overture-repo-'));
  vi.stubEnv('HOUSEY_SITE_CACHE', dir);
  repo = new SiteOvertureRepository();
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const ageFile = async (file: string, ms: number) => {
  const old = new Date(Date.now() - ms);
  await utimes(file, old, old);
};

describe('tiles', () => {
  it('keeps a tile gzipped at <cache>/overture/<release>/<z>/<x>/<y>.mvt.gz and reads it back decompressed', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);

    const file = join(dir, 'overture', RELEASE, '14', '8187', '5448.mvt.gz');
    expect(repo.tileFile(RELEASE, TILE)).toBe(file);
    expect(plain(gunzipSync(await readFile(file)))).toEqual(plain(BYTES));
    expect(plain(await repo.readTile(RELEASE, TILE, Date.now()))).toEqual(plain(BYTES));
  });

  it('has nothing for a tile that was never stored', async () => {
    expect(await repo.readTile(RELEASE, TILE, Date.now())).toBeUndefined();
  });

  it('remembers "no tile there" as an empty file and reads it as an empty array', async () => {
    await repo.writeTile(RELEASE, TILE, new Uint8Array());

    expect((await stat(repo.tileFile(RELEASE, TILE))).size).toBe(0);
    expect(await repo.readTile(RELEASE, TILE, Date.now())).toEqual(new Uint8Array());
  });

  it('treats a damaged file as a miss', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await writeFile(repo.tileFile(RELEASE, TILE), 'not gzip');

    expect(await repo.readTile(RELEASE, TILE, Date.now())).toBeUndefined();
  });

  it('treats a file that inflates to more than the tile cap as a miss', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await writeFile(repo.tileFile(RELEASE, TILE), gzipSync(Buffer.alloc(25 * 1024 * 1024)));

    expect(await repo.readTile(RELEASE, TILE, Date.now())).toBeUndefined();
  });

  it('treats a file older than a month as a miss', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await ageFile(repo.tileFile(RELEASE, TILE), 2 * OVERTURE_TTL_MS);

    expect(await repo.readTile(RELEASE, TILE, Date.now())).toBeUndefined();
  });

  it('writes over a damaged file', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await writeFile(repo.tileFile(RELEASE, TILE), 'not gzip');

    await repo.writeTile(RELEASE, TILE, BYTES);

    expect(plain(await repo.readTile(RELEASE, TILE, Date.now()))).toEqual(plain(BYTES));
  });
});

describe('eviction', () => {
  it('deletes the oldest tile files that would push the folder over the cap, never the one just written', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await ageFile(repo.tileFile(RELEASE, TILE), 3600_000);
    const size = (await stat(repo.tileFile(RELEASE, TILE))).size;
    repo.capBytes = size + size / 2;

    await repo.writeTile(RELEASE, OTHER, BYTES);

    await expect(stat(repo.tileFile(RELEASE, TILE))).rejects.toThrow();
    expect(plain(await repo.readTile(RELEASE, OTHER, Date.now()))).toEqual(plain(BYTES));
  });

  it('keeps everything while the folder fits', async () => {
    await repo.writeTile(RELEASE, TILE, BYTES);
    await repo.writeTile(RELEASE, OTHER, BYTES);

    expect(plain(await repo.readTile(RELEASE, TILE, Date.now()))).toEqual(plain(BYTES));
    expect(plain(await repo.readTile(RELEASE, OTHER, Date.now()))).toEqual(plain(BYTES));
  });
});

describe('the remembered release', () => {
  const saved = { at: 1_000, release: { release: RELEASE, url: ARCHIVE_URL } };

  it('round trips through <cache>/overture/latest.json', async () => {
    await repo.writeLatest(saved);

    expect(JSON.parse(await readFile(join(dir, 'overture', 'latest.json'), 'utf8'))).toEqual({
      at: 1_000,
      release: RELEASE,
      url: ARCHIVE_URL,
    });
    expect(await repo.readLatest()).toEqual(saved);
  });

  it('is undefined when there is no file, it is not JSON, or it names an unchecked archive', async () => {
    expect(await repo.readLatest()).toBeUndefined();
    await repo.writeLatest(saved);
    const file = join(dir, 'overture', 'latest.json');

    await writeFile(file, '{not json');
    expect(await repo.readLatest()).toBeUndefined();

    await writeFile(file, JSON.stringify({ at: 1, release: RELEASE, url: 'https://evil.example/x.pmtiles' }));
    expect(await repo.readLatest()).toBeUndefined();
  });
});
