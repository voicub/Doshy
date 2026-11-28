import { mkdtemp, readdir, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteTileRepository } from '@/features/site/data/site-tile.repository';
import { tileProvider } from '@/features/site/domain/site-tiles.utils';

const P = tileProvider({});
const bytes = (n: number, fill = 7) => new Uint8Array(n).fill(fill);
const bytesOf = async (repo: SiteTileRepository, t: { z: number; x: number; y: number }) => {
  const b = await repo.read(P, t);
  return b && new Uint8Array(b);
};

describe('SiteTileRepository', () => {
  let cwd: string;
  let dir: string;
  beforeEach(async () => {
    cwd = await mkdtemp(join(tmpdir(), 'site-tiles-'));
    dir = join(cwd, 'data', 'site-tiles');
    vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  });
  afterEach(() => rm(cwd, { recursive: true, force: true }));

  it('keeps a picture at data/site-tiles/<provider key>/<z>/<x>/<y>.jpg, one folder per provider', async () => {
    const repo = new SiteTileRepository();
    await repo.write(P, { z: 17, x: 5, y: 6 }, bytes(40));
    expect((await stat(join(dir, P.key, '17', '5', '6.jpg'))).size).toBe(40);
    expect((await readdir(join(dir, P.key, '17', '5'))).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect(await bytesOf(repo, { z: 17, x: 5, y: 6 })).toEqual(bytes(40));
    expect(await repo.read(tileProvider({ SITE_TILE_URL: 'https://x.example/{z}/{x}/{y}.jpg' }), { z: 17, x: 5, y: 6 })).toBeNull();
  });

  it('a missing picture reads as null', async () => {
    expect(await new SiteTileRepository().read(P, { z: 1, x: 0, y: 0 })).toBeNull();
  });

  it('the folder stays under its cap, oldest files first', async () => {
    const repo = new SiteTileRepository();
    repo.capBytes = 250;
    const a = { z: 17, x: 1, y: 1 };
    await repo.write(P, a, bytes(100));
    const old = new Date(Date.now() - 5000);
    await utimes(join(dir, P.key, '17', '1', '1.jpg'), old, old);
    await repo.write(P, { z: 17, x: 2, y: 1 }, bytes(100));
    const fresh = new SiteTileRepository(); // a restart counts the folder again
    fresh.capBytes = 250;
    await fresh.write(P, { z: 17, x: 3, y: 1 }, bytes(100));
    expect(await repo.read(P, a)).toBeNull();
    expect(await repo.read(P, { z: 17, x: 2, y: 1 })).not.toBeNull();
    expect(await repo.read(P, { z: 17, x: 3, y: 1 })).not.toBeNull();
  });
});
