import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readZip } from '@/features/models/domain/glb.utils';
import { readZipDirectory, readZipEntry } from '@/features/backup/domain/zip-reader.utils';
import { zipLength } from '@/features/backup/domain/zip-writer.utils';
import { BUNDLE_LIMITS } from '@/features/backup/domain/backup-bundle.utils';
import { entry, memorySource, zipBytes } from './backup-zip.harness';

const big = Buffer.alloc(2_500_000, 7); // more than two 1 MiB chunks

describe('zip writer', () => {
  it('writes a zip our reader and the existing model archive reader both read back byte for byte', async () => {
    const entries = [
      entry('a.txt', 'hello'),
      entry('dir/b.json', '{"x":1}'),
      entry('empty', ''),
      entry('big.bin', big),
      entry('naive-é.txt', 'unicode name'),
    ];
    const zip = await zipBytes(entries);

    const src = memorySource(zip);
    const read = readZipDirectory(src, BUNDLE_LIMITS);
    expect(read.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    for (const e of read)
      expect(
        Buffer.from(readZipEntry(src, e)).equals(
          Buffer.from(entries.find((x) => x.name === e.name)!.data() as Uint8Array),
        ),
      ).toBe(true);

    const old = readZip(zip, { maxTotal: 10_000_000, maxEntries: 50 });
    expect(Buffer.from(old.get('a.txt')!).toString()).toBe('hello');
    expect(old.get('big.bin')!.length).toBe(big.length);
  });

  it('announces the exact length before writing', async () => {
    const entries = [entry('a.txt', 'hello'), entry('né/big.bin', big)];
    expect((await zipBytes(entries)).length).toBe(zipLength(entries));
  });

  it('refuses an entry whose data is not the size it announced', async () => {
    await expect(
      zipBytes([{ name: 'x', size: 5, data: () => Buffer.from('four') }]),
    ).rejects.toThrow(/changed size/);
  });

  // The zip must open in the tools people have, not only in our own reader.
  it('passes unzip -t and Python zipfile', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'doshy-zip-'));
    try {
      const file = join(dir, 'x.zip');
      writeFileSync(
        file,
        await zipBytes([entry('a.txt', 'hello'), entry('big.bin', big), entry('résumé.txt', 'é')]),
      );
      expect(execFileSync('unzip', ['-t', file]).toString()).toMatch(/No errors detected/);
      const py =
        'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(sorted(z.namelist()))';
      expect(execFileSync('python3', ['-c', py, file]).toString()).toContain('résumé.txt');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
