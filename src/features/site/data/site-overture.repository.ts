// Disk cache of the Overture source: `<dir>/<release>/<z>/<x>/<y>.mvt.gz` (gzip; an empty file means "no tile there") and `<dir>/latest.json`.
// The folder is `<HOUSEY_SITE_CACHE or data/site-cache>/overture`, resolved on every call. Node only (fs, zlib).
import { injectable } from 'inversify';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { evictionPlan, type CacheFile } from '@/core/utils/disk-cache.utils';
import { externalCacheDir } from '@/core/utils/external-data.utils';
import {
  MAX_TILE_BYTES,
  OVERTURE_CACHE_CAP_BYTES,
  OVERTURE_TTL_MS,
} from '@/features/site/domain/site-overture.constants';
import type { SavedRelease } from '@/features/site/domain/site-overture.model';
import { savedReleaseOf } from '@/features/site/domain/site-overture-release.utils';
import type { ISiteOvertureCache } from '@/features/site/domain/site-overture.repository.interface';
import type { TileId } from '@/features/site/domain/site-overture.utils';

/** How deep below the cache folder tile files sit (`<release>/<z>/<x>/<y>.mvt.gz`): the listing for the eviction goes no further. */
const LIST_DEPTH = 4;

async function listFiles(dir: string, depth = 0): Promise<CacheFile[]> {
  const out: CacheFile[] = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const path = join(dir, e.name);
    if (e.isDirectory() && depth < LIST_DEPTH) out.push(...(await listFiles(path, depth + 1)));
    else if (e.isFile() && e.name.endsWith('.gz')) {
      const s = await stat(path).catch(() => null);
      if (s) out.push({ path, size: s.size, mtimeMs: s.mtimeMs });
    }
  }
  return out;
}

async function writeAtomic(file: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, bytes);
  await rename(tmp, file);
}

@injectable()
export class SiteOvertureRepository implements ISiteOvertureCache {
  /** The folder is kept under this many bytes (a field so a test can shrink it). */
  capBytes = OVERTURE_CACHE_CAP_BYTES;

  tileFile(release: string, t: TileId): string {
    return join(externalCacheDir('overture'), release, String(t.z), String(t.x), `${t.y}.mvt.gz`);
  }

  async readLatest(): Promise<SavedRelease | undefined> {
    try {
      const text = await readFile(join(externalCacheDir('overture'), 'latest.json'), 'utf8');
      return savedReleaseOf(JSON.parse(text));
    } catch {
      return undefined;
    }
  }

  async writeLatest(saved: SavedRelease): Promise<void> {
    const text = JSON.stringify({ at: saved.at, ...saved.release });
    await writeAtomic(join(externalCacheDir('overture'), 'latest.json'), new TextEncoder().encode(text));
  }

  async readTile(release: string, t: TileId, now: number): Promise<Uint8Array | undefined> {
    const file = this.tileFile(release, t);
    const age = await stat(file).then(
      (s) => now - s.mtimeMs,
      () => Infinity,
    );
    if (!(age < OVERTURE_TTL_MS)) return undefined;
    const stored = await readFile(file).catch(() => null);
    if (!stored) return undefined;
    if (stored.length === 0) return new Uint8Array();
    try {
      return gunzipSync(stored, { maxOutputLength: MAX_TILE_BYTES });
    } catch {
      return undefined; // a damaged cache file: the caller reads the archive again
    }
  }

  async writeTile(release: string, t: TileId, bytes: Uint8Array): Promise<void> {
    const file = this.tileFile(release, t);
    const stored = bytes.length === 0 ? bytes : gzipSync(bytes);
    await writeAtomic(file, stored);
    const others = (await listFiles(externalCacheDir('overture'))).filter((f) => f.path !== file);
    await Promise.all(
      evictionPlan(others, stored.length, this.capBytes).map((p) => unlink(p).catch(() => {})),
    );
  }
}
