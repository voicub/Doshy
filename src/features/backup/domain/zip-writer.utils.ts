import { crc32 } from 'node:zlib';

/**
 * A zip writer for the bundle: the "store" method (no compression: models and pictures are compressed already, and the plan text is small), CRC-32,
 * UTF-8 names, no zip64 (the bundle stays under 1.5 GB, one entry under 4 GB, fewer than 65535 entries). It is a generator, so a big bundle is
 * written to the socket entry by entry and only one entry's bytes are in memory at a time.
 */

export type ZipEntry = {
  /** a relative path with forward slashes, no leading slash */
  name: string;
  /** the exact length `data()` will return */
  size: number;
  data: () => Uint8Array | Promise<Uint8Array>;
};

const LOCAL = 30;
const CENTRAL = 46;
const END = 22;
const CHUNK = 1024 * 1024;
const MAX_ZIP32 = 0xffffffff;
const MAX_ENTRIES = 0xfffe;

const nameBytes = (name: string) => Buffer.from(name, 'utf8');

/** DOS date and time of a moment (local fields, 2 second resolution; a zip has no time zone). Years before 1980 are written as 1980. */
function dosStamp(at: Date): { time: number; date: number } {
  const year = Math.max(1980, at.getFullYear());
  return {
    time: (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate(),
  };
}

/** The length of the whole zip for these entries: known before a byte is written, so a download can announce its size. */
export function zipLength(entries: readonly Pick<ZipEntry, 'name' | 'size'>[]): number {
  let total = END;
  for (const e of entries) total += LOCAL + CENTRAL + 2 * nameBytes(e.name).length + e.size;
  return total;
}

function localHeader(
  name: Buffer,
  size: number,
  crc: number,
  at: { time: number; date: number },
): Buffer {
  const h = Buffer.alloc(LOCAL + name.length);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4); // version needed
  h.writeUInt16LE(0x0800, 6); // flags: names are UTF-8
  h.writeUInt16LE(0, 8); // method 0: stored
  h.writeUInt16LE(at.time, 10);
  h.writeUInt16LE(at.date, 12);
  h.writeUInt32LE(crc, 14);
  h.writeUInt32LE(size, 18);
  h.writeUInt32LE(size, 22);
  h.writeUInt16LE(name.length, 26);
  h.writeUInt16LE(0, 28);
  name.copy(h, LOCAL);
  return h;
}

function centralHeader(
  name: Buffer,
  size: number,
  crc: number,
  offset: number,
  at: { time: number; date: number },
): Buffer {
  const h = Buffer.alloc(CENTRAL + name.length);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(0x031e, 4); // made by: Unix, 3.0
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(0x0800, 8);
  h.writeUInt16LE(0, 10);
  h.writeUInt16LE(at.time, 12);
  h.writeUInt16LE(at.date, 14);
  h.writeUInt32LE(crc, 16);
  h.writeUInt32LE(size, 20);
  h.writeUInt32LE(size, 24);
  h.writeUInt16LE(name.length, 28);
  h.writeUInt32LE((0o100644 << 16) >>> 0, 38); // a regular file, rw-r--r--
  h.writeUInt32LE(offset, 42);
  name.copy(h, CENTRAL);
  return h;
}

/** The zip as chunks (headers, then the data in pieces of at most 1 MiB, then the directory). Throws when an entry's data is not the size it announced. */
export async function* zipChunks(
  entries: readonly ZipEntry[],
  modified: Date,
): AsyncGenerator<Uint8Array> {
  if (entries.length > MAX_ENTRIES) throw new Error('too many files for a zip');
  const at = dosStamp(modified);
  const central: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = nameBytes(e.name);
    const data = await e.data();
    if (data.length !== e.size) throw new Error(`"${e.name}" changed size while it was written`);
    if (offset > MAX_ZIP32 - LOCAL - name.length - data.length)
      throw new Error('the zip is too large');
    const crc = crc32(data);
    const head = localHeader(name, data.length, crc, at);
    central.push(centralHeader(name, data.length, crc, offset, at));
    yield head;
    for (let i = 0; i < data.length; i += CHUNK) yield data.subarray(i, i + CHUNK);
    offset += head.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  yield* central;
  const end = Buffer.alloc(END);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  yield end;
}
