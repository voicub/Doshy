import { injectable } from 'inversify';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { evictionPlan, type CacheFile } from '@/core/utils/disk-cache.utils';
import { externalCacheDir } from '@/core/utils/external-data.utils';
import type { ISiteTerrainTileCache } from '@/features/site/domain/site-terrain-tile.repository.interface';
import { TERRAIN_CACHE_CAP_BYTES, type TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';

/** Where a tile lives on disk. */
export const terrainTilePath = (dir: string, t: TerrainTileId): string => join(dir, String(t.z), String(t.x), `${t.y}.png`);

async function listFiles(dir: string, depth = 0): Promise<CacheFile[]> {
  const out: CacheFile[] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, e.name);
    if (e.isDirectory() && depth < 3) out.push(...(await listFiles(path, depth + 1)));
    else if (e.isFile() && e.name.endsWith('.png')) {
      const s = await stat(path).catch(() => null);
      if (s) out.push({ path, size: s.size, mtimeMs: s.mtimeMs });
    }
  }
  return out;
}

@injectable()
export class SiteTerrainTileRepository implements ISiteTerrainTileCache {
  /** The folder is trimmed to this many bytes, oldest first. */
  capBytes = TERRAIN_CACHE_CAP_BYTES;

  async age(tile: TerrainTileId, now: number): Promise<number> {
    return stat(terrainTilePath(externalCacheDir('terrain'), tile)).then((s) => now - s.mtimeMs, () => Infinity);
  }

  async read(tile: TerrainTileId): Promise<Uint8Array | null> {
    return readFile(terrainTilePath(externalCacheDir('terrain'), tile)).catch(() => null);
  }

  async write(tile: TerrainTileId, bytes: Uint8Array): Promise<void> {
    const dir = externalCacheDir('terrain');
    const file = terrainTilePath(dir, tile);
    await mkdir(join(file, '..'), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, bytes);
    await rename(tmp, file);
    const files = (await listFiles(dir)).filter((f) => f.path !== file);
    await Promise.all(evictionPlan(files, bytes.length, this.capBytes).map((p) => unlink(p).catch(() => {})));
  }
}
