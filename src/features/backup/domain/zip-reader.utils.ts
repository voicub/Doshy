import { crc32, inflateRawSync } from 'node:zlib';
import { HttpError } from '@/core/services/http/http.errors';

/**
 * Reading a zip from a file without loading it: the directory at the end is parsed first (with every limit that guards against a zip bomb), then
 * entries are read one at a time by offset. `ByteSource` is the file (data layer) or a buffer (tests). Only "stored" and "deflate" are understood;
 * encrypted, split and zip64 files are refused. Nothing here writes a file: an entry name is only ever a key into the bundle's known files.
 */

export type ByteSource = { size: number; read(offset: number, length: number): Uint8Array };

export type ZipLimits = {
  maxEntries: number;
  maxEntryBytes: number;
  maxUnpackedBytes: number;
  /** an entry that expands more than this many times is refused (unless it is small) */
  maxRatio: number;
};

export type ZipFileEntry = {
  name: string;
  method: 0 | 8;
  compressed: number;
  size: number;
  crc: number;
  /** where the entry's local header starts */
  offset: number;
};

const damaged = () =>
  new HttpError(400, 'bad_bundle', 'That file is not a Doshy bundle (the zip is damaged).');
const refused = (message: string) => new HttpError(400, 'bad_bundle', message);
const tooBig = (message: string) => new HttpError(413, 'too_big', message);

const SIG_END = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const MAX_COMMENT = 0xffff;
const MAX_DIRECTORY_BYTES = 16 * 1024 * 1024;
const SMALL = 1024 * 1024;
const MAX_NAME = 255;

/** Why an entry name is not acceptable, or null. Refuses anything that could point outside the bundle if a tool ever unpacked it. */
export function entryNameProblem(name: string): string | null {
  if (!name || name.length > MAX_NAME) return 'a file name is empty or too long';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(name))
    return `"${name.replace(/[^\x20-\x7e]/g, '?')}" has odd characters`;
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return `"${name}" is an absolute path`;
  const parts = name.replace(/\/$/, '').split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..'))
    return `"${name}" tries to leave the bundle`;
  return null;
}

function findEnd(src: ByteSource): { at: number; view: DataView } {
  const span = Math.min(src.size, 22 + MAX_COMMENT);
  const base = src.size - span;
  const tail = src.read(base, span);
  const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let i = span - 22; i >= 0; i--)
    if (view.getUint32(i, true) === SIG_END)
      return { at: base + i, view: new DataView(tail.buffer, tail.byteOffset + i, 22) };
  throw refused('That file is not a Doshy bundle (it is not a zip file).');
}

/** The entries of the zip (directories left out), refused when anything about them is unsafe. */
export function readZipDirectory(src: ByteSource, limits: ZipLimits): ZipFileEntry[] {
  if (src.size < 22) throw refused('That file is not a Doshy bundle (it is not a zip file).');
  const { at, view: end } = findEnd(src);
  const count = end.getUint16(10, true);
  const dirSize = end.getUint32(12, true);
  const dirAt = end.getUint32(16, true);
  if (end.getUint16(4, true) !== 0 || end.getUint16(6, true) !== 0)
    throw refused('Split zip files are not supported.');
  if (count === 0xffff || dirSize === 0xffffffff || dirAt === 0xffffffff)
    throw tooBig('That zip is too large for a Doshy bundle.');
  if (count > limits.maxEntries)
    throw tooBig(`That bundle holds too many files (${limits.maxEntries} at most).`);
  if (dirSize > MAX_DIRECTORY_BYTES || dirAt + dirSize > at) throw damaged();
  const dir = src.read(dirAt, dirSize);
  const v = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const out: ZipFileEntry[] = [];
  const seen = new Set<string>();
  let unpacked = 0;
  let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > dir.length || v.getUint32(p, true) !== SIG_CENTRAL) throw damaged();
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const crc = v.getUint32(p + 16, true);
    const compressed = v.getUint32(p + 20, true);
    const size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const skip = nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    if (p + 46 + skip > dir.length) throw damaged();
    const name = Buffer.from(dir.subarray(p + 46, p + 46 + nameLen)).toString('utf8');
    p += 46 + skip;

    const problem = entryNameProblem(name);
    if (problem) throw refused(`That bundle is not safe to open: ${problem}.`);
    const key = name.toLowerCase();
    if (seen.has(key)) throw refused(`That bundle lists "${name}" twice.`);
    seen.add(key);
    if (name.endsWith('/')) continue; // a folder entry: nothing to read
    if (flags & 0x2001) throw refused('Encrypted zip files are not supported.');
    if (method !== 0 && method !== 8)
      throw refused('That zip uses a compression Doshy does not read.');
    if (compressed === 0xffffffff || size === 0xffffffff || offset === 0xffffffff)
      throw tooBig('That zip is too large for a Doshy bundle.');
    if (size > limits.maxEntryBytes) throw tooBig(`"${name}" is too large to import.`);
    if (method === 0 && compressed !== size) throw damaged();
    if (method === 8 && size > SMALL && size / Math.max(compressed, 1) > limits.maxRatio)
      throw refused(`"${name}" expands too much to be a real file.`);
    unpacked += size;
    if (unpacked > limits.maxUnpackedBytes)
      throw tooBig('That bundle would unpack to far too much data.');
    if (offset + 30 + compressed > dirAt) throw damaged();
    out.push({ name, method, compressed, size, crc, offset });
  }
  return out;
}

/** Where an entry's data starts, after checking its local header is what the directory said. */
function dataStart(src: ByteSource, e: ZipFileEntry): number {
  const h = src.read(e.offset, 30);
  const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
  if (h.length < 30 || v.getUint32(0, true) !== SIG_LOCAL) throw damaged();
  const nameLen = v.getUint16(26, true);
  if (
    nameLen !== Buffer.byteLength(e.name) ||
    Buffer.from(src.read(e.offset + 30, nameLen)).toString('utf8') !== e.name
  )
    throw damaged();
  return e.offset + 30 + nameLen + v.getUint16(28, true);
}

/** The first `n` bytes of an entry without checking its checksum (a stored entry is read in place; a deflated one is unpacked whole). */
export function peekZipEntry(src: ByteSource, e: ZipFileEntry, n: number): Uint8Array {
  if (e.method !== 0) return readZipEntry(src, e).subarray(0, n);
  return src.read(dataStart(src, e), Math.min(n, e.size));
}

/** An entry's bytes, unpacked and checked against its size and CRC-32. */
export function readZipEntry(src: ByteSource, e: ZipFileEntry): Uint8Array {
  const start = dataStart(src, e);
  const raw = src.read(start, e.compressed);
  if (raw.length !== e.compressed) throw damaged();
  let data: Uint8Array = raw;
  if (e.method === 8) {
    try {
      data = inflateRawSync(raw, { maxOutputLength: Math.max(e.size, 1) });
    } catch {
      throw damaged();
    }
  }
  if (data.length !== e.size || crc32(data) !== e.crc) throw damaged();
  return data;
}
