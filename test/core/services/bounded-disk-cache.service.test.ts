import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boundedCache } from '@/core/services/bounded-disk-cache.service';

const bytes = (n: number, fill = 1) => new Uint8Array(n).fill(fill);

describe('boundedCache', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'doshy-cache-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('keeps what it is given and reads it back', async () => {
    const cache = boundedCache(dir, 1000, ['files']);
    await cache.put('files', 'a.bin', bytes(10, 7));
    expect([...(await cache.get('files', 'a.bin'))!]).toEqual([...bytes(10, 7)]);
    expect(await cache.get('files', 'missing.bin')).toBeNull();
  });

  it('refuses names and folders that could leave the cache or were never declared', async () => {
    const cache = boundedCache(dir, 1000, ['files']);
    await cache.put('files', '../escape.bin', bytes(5));
    await cache.put('other', 'a.bin', bytes(5));
    await cache.put('files', '.hidden', bytes(5));
    expect(await cache.get('files', '../escape.bin')).toBeNull();
    expect(await cache.get('other', 'a.bin')).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it('does not keep a file bigger than the whole cache', async () => {
    const cache = boundedCache(dir, 10, ['files']);
    await cache.put('files', 'big.bin', bytes(11));
    expect(await cache.get('files', 'big.bin')).toBeNull();
  });

  it('makes room by deleting the least recently used file first', async () => {
    const cache = boundedCache(dir, 25, ['files']);
    await cache.put('files', 'old.bin', bytes(10));
    await cache.put('files', 'new.bin', bytes(10));
    const long = new Date(Date.now() - 60_000);
    await utimes(join(dir, 'files', 'old.bin'), long, long);
    await cache.put('files', 'third.bin', bytes(10));
    expect(await cache.get('files', 'old.bin')).toBeNull();
    expect(await cache.get('files', 'new.bin')).not.toBeNull();
    expect(await cache.get('files', 'third.bin')).not.toBeNull();
  });

  it('counts a read as a use: the file read last survives', async () => {
    const cache = boundedCache(dir, 25, ['files']);
    await cache.put('files', 'a.bin', bytes(10));
    await cache.put('files', 'b.bin', bytes(10));
    const long = new Date(Date.now() - 60_000);
    await utimes(join(dir, 'files', 'a.bin'), long, long);
    await utimes(
      join(dir, 'files', 'b.bin'),
      new Date(Date.now() - 30_000),
      new Date(Date.now() - 30_000),
    );
    await cache.get('files', 'a.bin');
    await cache.put('files', 'c.bin', bytes(10));
    expect(await cache.get('files', 'b.bin')).toBeNull();
    expect(await cache.get('files', 'a.bin')).not.toBeNull();
  });

  it('never throws when the disk refuses: it logs and serves on', async () => {
    await writeFile(join(dir, 'files'), 'a file where the folder should be');
    const logs: string[] = [];
    const cache = boundedCache(dir, 1000, ['files'], (m) => logs.push(m));
    await expect(cache.put('files', 'a.bin', bytes(5))).resolves.toBeUndefined();
    expect(logs).toHaveLength(1);
    expect((await stat(join(dir, 'files'))).isFile()).toBe(true);
  });
});
