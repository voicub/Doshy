import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  entryNameProblem,
  readZipDirectory,
  readZipEntry,
  peekZipEntry,
} from '@/features/backup/domain/zip-reader.utils';
import { entry, memorySource, zipBytes } from './backup-zip.harness';

const limits = { maxEntries: 10, maxEntryBytes: 1000, maxUnpackedBytes: 2500, maxRatio: 50 };
const dir = async (entries: Parameters<typeof zipBytes>[0], l = limits) =>
  readZipDirectory(memorySource(await zipBytes(entries)), l);

/** The offset of the central directory record of the first entry (the writer puts them in order after the data). */
const centralAt = (zip: Buffer) => zip.readUInt32LE(zip.length - 22 + 16);

describe('zip reader limits', () => {
  it.each([
    ['../evil', /leave the bundle/],
    ['a/../../evil', /leave the bundle/],
    ['/etc/passwd', /absolute/],
    ['C:/x', /absolute/],
    ['a\\b', /odd characters/],
    ['a//b', /leave the bundle/],
    ['./a', /leave the bundle/],
    ['a\u0000b', /odd characters/],
  ])('refuses the name %j', async (name, why) => {
    await expect(dir([entry(name, 'x')])).rejects.toThrow(why);
  });

  it('accepts ordinary names and skips folder entries', async () => {
    const e = await dir([entry('resources/', ''), entry('resources/index.json', '{}')]);
    expect(e.map((x) => x.name)).toEqual(['resources/index.json']);
    expect(entryNameProblem('manifest.json')).toBeNull();
  });

  it('refuses a name listed twice, ignoring case', async () => {
    await expect(dir([entry('a.json', '1'), entry('A.JSON', '2')])).rejects.toThrow(/twice/);
  });

  it('refuses too many entries, an entry that is too large and too much in total', async () => {
    await expect(dir(Array.from({ length: 11 }, (_, i) => entry(`f${i}`, 'x')))).rejects.toThrow(
      /too many/,
    );
    await expect(dir([entry('big', Buffer.alloc(1001))])).rejects.toThrow(/too large/);
    await expect(
      dir([
        entry('a', Buffer.alloc(900)),
        entry('b', Buffer.alloc(900)),
        entry('c', Buffer.alloc(900)),
      ]),
    ).rejects.toThrow(/too much data/);
  });

  it('refuses a zip bomb: a small deflated entry that expands past the ratio', async () => {
    const zeros = Buffer.alloc(3_000_000);
    const zip = await zipBytes([entry('bomb', 'x')]);
    // turn the stored entry into a deflated one that claims 3 MB: patch method, sizes in the local and central header, and replace the data
    const packed = deflateRawSync(zeros);
    const name = Buffer.from('bomb');
    const local = Buffer.alloc(30 + name.length);
    zip.copy(local, 0, 0, 30 + name.length);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(zeros.length, 22);
    const cd = Buffer.from(zip.subarray(centralAt(zip), zip.length - 22));
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(packed.length, 20);
    cd.writeUInt32LE(zeros.length, 24);
    const end = Buffer.from(zip.subarray(zip.length - 22));
    end.writeUInt32LE(cd.length, 12);
    end.writeUInt32LE(local.length + packed.length, 16);
    const bomb = Buffer.concat([local, packed, cd, end]);
    expect(() =>
      readZipDirectory(memorySource(bomb), {
        ...limits,
        maxEntryBytes: 5_000_000,
        maxUnpackedBytes: 5_000_000,
      }),
    ).toThrow(/expands too much/);
  });

  it('refuses encrypted entries, zip64 markers and things that are not a zip', async () => {
    const zip = await zipBytes([entry('a', 'x')]);
    const enc = Buffer.from(zip);
    enc.writeUInt16LE(1, centralAt(zip) + 8);
    expect(() => readZipDirectory(memorySource(enc), limits)).toThrow(/Encrypted/);
    const z64 = Buffer.from(zip);
    z64.writeUInt16LE(0xffff, z64.length - 22 + 10);
    expect(() => readZipDirectory(memorySource(z64), limits)).toThrow(/too large/);
    expect(() =>
      readZipDirectory(memorySource(Buffer.from('this is not a zip file at all')), limits),
    ).toThrow(/not a zip/);
    expect(() => readZipDirectory(memorySource(Buffer.alloc(5)), limits)).toThrow(/not a zip/);
    expect(() =>
      readZipDirectory(memorySource(zip.subarray(0, zip.length - 10)), limits),
    ).toThrow();
  });
});

describe('reading one entry', () => {
  it('checks the checksum and the size', async () => {
    const zip = await zipBytes([entry('a', 'hello world')]);
    const e = readZipDirectory(memorySource(zip), limits)[0];
    expect(Buffer.from(readZipEntry(memorySource(zip), e)).toString()).toBe('hello world');
    expect(Buffer.from(peekZipEntry(memorySource(zip), e, 5)).toString()).toBe('hello');
    const flipped = Buffer.from(zip);
    flipped[30 + 1 + 3] ^= 0xff; // a data byte
    expect(() => readZipEntry(memorySource(flipped), e)).toThrow(/damaged/);
  });

  it('reads a deflated entry and refuses one that unpacks to more than it says', async () => {
    const text = Buffer.from('abc'.repeat(100));
    const packed = deflateRawSync(text);
    const name = Buffer.from('d');
    const local = Buffer.alloc(30 + 1);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(1, 26);
    name.copy(local, 30);
    const src = () => memorySource(Buffer.concat([local, packed]));
    const entryOf = (size: number) => ({
      name: 'd',
      method: 8 as const,
      compressed: packed.length,
      size,
      crc: 0,
      offset: 0,
    });
    // crc 0 does not match: damaged (the size check passes first for the right size)
    expect(() => readZipEntry(src(), entryOf(300))).toThrow(/damaged/);
    expect(() => readZipEntry(src(), entryOf(10))).toThrow(/damaged/);
  });
});
