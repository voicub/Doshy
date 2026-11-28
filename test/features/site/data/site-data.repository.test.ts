import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteDataRepository } from '@/features/site/data/site-data.repository';
import { CACHE_TTL_MS, PARTIAL_TTL_MS } from '@/features/site/domain/site-data.constants';
import type { SiteData } from '@/features/site/domain/site.model';

const data: SiteData = { version: 1, center: { lat: 51, lon: 0 }, radius: 100, fetchedAt: 1000, buildings: [], trees: [], areas: [], roads: [], attribution: [], notes: [] };

describe('SiteDataRepository', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'site-data-'));
    vi.stubEnv('HOUSEY_SITE_CACHE', dir);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('keeps one json file per key under <cache>/data', async () => {
    await new SiteDataRepository().write('51.47790_-0.00150_r150', { complete: true, data });
    expect(await readdir(join(dir, 'data'))).toEqual(['51.47790_-0.00150_r150.json']);
  });

  it('a complete entry lives 30 days, a partial one 10 minutes', async () => {
    const repo = new SiteDataRepository();
    await repo.write('a', { complete: true, data });
    await repo.write('b', { complete: false, data });
    expect(await repo.read('a', 1000 + CACHE_TTL_MS - 1)).toEqual(data);
    expect(await repo.read('a', 1000 + CACHE_TTL_MS + 1)).toBeUndefined();
    expect(await repo.read('b', 1000 + PARTIAL_TTL_MS - 1)).toEqual(data);
    expect(await repo.read('b', 1000 + PARTIAL_TTL_MS + 1)).toBeUndefined();
  });

  it('a missing key and a file that is not ours read as nothing', async () => {
    const repo = new SiteDataRepository();
    expect(await repo.read('missing', 1000)).toBeUndefined();
    await repo.write('junk', { complete: true, data: { nope: 1 } as unknown as SiteData });
    expect(await repo.read('junk', 1000)).toBeUndefined();
  });

  it('the folder stays bounded to the newest 200 files and leaves no temporary file', async () => {
    const repo = new SiteDataRepository();
    for (let i = 0; i < 205; i++) await repo.write(`k${i}`, { complete: true, data });
    const files = await readdir(join(dir, 'data'));
    expect(files.length).toBeLessThanOrEqual(200);
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });
});
