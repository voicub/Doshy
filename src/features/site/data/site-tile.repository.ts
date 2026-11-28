import { injectable } from 'inversify';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE_CAP_BYTES, evictionPlan, type CacheFile } from '@/core/utils/disk-cache.utils';
import type { ISiteTileCache } from '@/features/site/domain/site-tile.repository.interface';
import type { TileId, TileProvider } from '@/features/site/domain/site-tiles.utils';

const cacheDir = () => join(process.cwd(), 'data', 'site-tiles');

async function listCache(dir: string): Promise<CacheFile[]> {
  const out: CacheFile[] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listCache(path)));
    else if (e.isFile()) {
      const s = await stat(path).catch(() => null);
      if (s) out.push({ path, size: s.size, mtimeMs: s.mtimeMs });
    }
  }
  return out;
}

const fileOf = (p: TileProvider, t: TileId) => join(cacheDir(), p.key, String(t.z), String(t.x), `${t.y}.jpg`);

@injectable()
export class SiteTileRepository implements ISiteTileCache {
  /** The folder is kept under this many bytes. */
  capBytes = CACHE_CAP_BYTES;
  /** The running total: counted once per server start, then kept by hand. */
  private cacheBytes: number | undefined;

  async read(provider: TileProvider, tile: TileId): Promise<Uint8Array | null> {
    return readFile(fileOf(provider, tile)).catch(() => null);
  }

  async write(provider: TileProvider, tile: TileId, bytes: Uint8Array): Promise<void> {
    const file = fileOf(provider, tile);
    await this.makeRoom(bytes.length);
    await mkdir(join(file, '..'), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, bytes);
    await rename(tmp, file);
    this.cacheBytes = (this.cacheBytes ?? 0) + bytes.length;
  }

  /** Keep the folder under the cap: oldest files go first. */
  private async makeRoom(incoming: number): Promise<void> {
    if (this.cacheBytes !== undefined && this.cacheBytes + incoming <= this.capBytes) return;
    const files = await listCache(cacheDir());
    const doomed = new Set(evictionPlan(files, incoming, this.capBytes));
    await Promise.all([...doomed].map((p) => unlink(p).catch(() => {})));
    this.cacheBytes = files.reduce((n, f) => (doomed.has(f.path) ? n : n + f.size), 0);
  }
}
