import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { terrainTilePath, SiteTerrainTileRepository } from '@/features/site/data/site-terrain-tile.repository';

const T = { z: 14, x: 8191, y: 5448 };
const bytes = (n: number, fill = 7) => new Uint8Array(n).fill(fill);
const bytesOf = async (repo: SiteTerrainTileRepository, t: typeof T) => {
  const b = await repo.read(t);
  return b && new Uint8Array(b);
};

describe('SiteTerrainTileRepository', () => {
  let root: string;
  let dir: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'site-terrain-'));
    dir = join(root, 'terrain');
    vi.stubEnv('HOUSEY_SITE_CACHE', root);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it('keeps a tile at <cache>/terrain/z/x/y.png, written atomically', async () => {
    const repo = new SiteTerrainTileRepository();
    await repo.write(T, bytes(300));
    expect(terrainTilePath(dir, T)).toBe(join(dir, '14', '8191', '5448.png'));
    expect((await stat(terrainTilePath(dir, T))).size).toBe(300);
    expect((await readdir(join(dir, '14', '8191'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(await bytesOf(repo, T)).toEqual(bytes(300));
  });

  it('a missing tile reads as null and is infinitely old', async () => {
    const repo = new SiteTerrainTileRepository();
    expect(await repo.read(T)).toBeNull();
    expect(await repo.age(T, Date.now())).toBe(Infinity);
  });

  it('the age is the time since the file was stored', async () => {
    const repo = new SiteTerrainTileRepository();
    await repo.write(T, bytes(10));
    const old = new Date(Date.now() - 5 * 24 * 3600_000);
    await utimes(terrainTilePath(dir, T), old, old);
    const age = await repo.age(T, Date.now());
    expect(Math.abs(age - 5 * 24 * 3600_000)).toBeLessThan(5000);
  });

  it('rewriting replaces the bytes', async () => {
    const repo = new SiteTerrainTileRepository();
    await repo.write(T, bytes(10, 1));
    await repo.write(T, bytes(20, 2));
    expect(await bytesOf(repo, T)).toEqual(bytes(20, 2));
  });

  it('the folder stays under its cap, oldest tile first, and files that are not tiles are left alone', async () => {
    const repo = new SiteTerrainTileRepository();
    repo.capBytes = 250;
    const a = { z: 11, x: 1000, y: 700 };
    const b = { z: 11, x: 1001, y: 700 };
    const c = { z: 11, x: 1002, y: 700 };
    await repo.write(a, bytes(100));
    const old = new Date(Date.now() - 5000);
    await utimes(terrainTilePath(dir, a), old, old);
    await repo.write(b, bytes(100));
    await writeFile(join(dir, 'notes.txt'), 'keep me');
    await repo.write(c, bytes(100));
    await expect(stat(terrainTilePath(dir, a))).rejects.toThrow();
    expect(await readFile(terrainTilePath(dir, c))).toHaveLength(100);
    expect(await readFile(terrainTilePath(dir, b))).toHaveLength(100);
    expect(await readFile(join(dir, 'notes.txt'), 'utf8')).toBe('keep me');
  });
});
