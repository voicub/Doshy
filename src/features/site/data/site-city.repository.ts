// Disk cache of the city source: `<HOUSEY_SITE_CACHE or data/site-cache>/city/<key>.obj.gz` (resolved on every call). Node only (fs).
import { injectable } from 'inversify';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CACHE_CAP_BYTES, evictionPlan, type CacheFile } from '@/core/utils/disk-cache.utils';
import { externalCacheDir } from '@/core/utils/external-data.utils';
import { CITY_TTL_MS } from '@/features/site/domain/site-city.model';
import type { ISiteCityCache } from '@/features/site/domain/site-city.repository.interface';

const CACHE_SUFFIX = '.obj.gz';

async function listCache(dir: string): Promise<CacheFile[]> {
  const out: CacheFile[] = [];
  for (const name of await readdir(dir).catch(() => [])) {
    if (!name.endsWith(CACHE_SUFFIX)) continue;
    const path = join(dir, name);
    const s = await stat(path).catch(() => null);
    if (s) out.push({ path, size: s.size, mtimeMs: s.mtimeMs });
  }
  return out;
}

@injectable()
export class SiteCityRepository implements ISiteCityCache {
  /** The folder is kept under this many bytes (a field so a test can shrink it). */
  capBytes = CACHE_CAP_BYTES;

  async read(key: string, now: number): Promise<Uint8Array | undefined> {
    try {
      const file = join(externalCacheDir('city'), `${key}${CACHE_SUFFIX}`);
      const s = await stat(file);
      if (now - s.mtimeMs >= CITY_TTL_MS) return undefined;
      const bytes = await readFile(file);
      return bytes[0] === 0x1f && bytes[1] === 0x8b ? bytes : undefined;
    } catch {
      return undefined;
    }
  }

  async write(key: string, bytes: Uint8Array): Promise<void> {
    const dir = externalCacheDir('city');
    const file = join(dir, `${key}${CACHE_SUFFIX}`);
    await mkdir(dir, { recursive: true });
    await Promise.all(
      evictionPlan(await listCache(dir), bytes.length, this.capBytes).map((p) => unlink(p).catch(() => {})),
    );
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, bytes);
    await rename(tmp, file);
  }
}
