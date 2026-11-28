import { injectable } from 'inversify';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { isRecord } from '@/core/utils/guards.utils';
import { CACHE_TTL_MS, PARTIAL_TTL_MS } from '@/features/site/domain/site-data.constants';
import type { ISiteDataCache, SiteDataEntry } from '@/features/site/domain/site-data.repository.interface';
import { isSiteData, type SiteData } from '@/features/site/domain/site.model';

/** The folder is resolved on every call from HOUSEY_SITE_CACHE, so a test or an owner changing the variable takes effect without a restart. */
const cacheDir = () => resolve(process.env.HOUSEY_SITE_CACHE || join('data', 'site-cache'), 'data');
const fileOf = (dir: string, key: string) => join(dir, `${key}.json`);

@injectable()
export class SiteDataRepository implements ISiteDataCache {
  /** The folder keeps at most this many files, the newest. */
  maxFiles = 200;

  async read(key: string, now: number): Promise<SiteData | undefined> {
    try {
      const e: unknown = JSON.parse(await readFile(fileOf(cacheDir(), key), 'utf8'));
      if (!isRecord(e) || !('complete' in e) || !isSiteData(e.data) || typeof e.data.fetchedAt !== 'number') return undefined;
      const data = e.data;
      return now - data.fetchedAt < (e.complete ? CACHE_TTL_MS : PARTIAL_TTL_MS) ? data : undefined;
    } catch {
      return undefined;
    }
  }

  async write(key: string, entry: SiteDataEntry): Promise<void> {
    const dir = cacheDir();
    await mkdir(dir, { recursive: true });
    const tmp = join(dir, `.${key}.${process.pid}.tmp`);
    await writeFile(tmp, JSON.stringify(entry));
    await rename(tmp, fileOf(dir, key));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
    if (files.length <= this.maxFiles) return;
    const aged = await Promise.all(files.map(async (f) => ({ f, t: (await stat(join(dir, f)).catch(() => null))?.mtimeMs ?? 0 })));
    for (const { f } of aged.sort((a, b) => a.t - b.t).slice(0, files.length - this.maxFiles)) await unlink(join(dir, f)).catch(() => {});
  }
}
