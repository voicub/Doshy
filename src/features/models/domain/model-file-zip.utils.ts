// A .gltf and the files it points to, chosen one by one or dropped as a folder, travel to the server as ONE zip (stored, not compressed), which the server
// already reads with its limits (`readZip`, `gltfZipToGlb` in glb.utils.ts). Built from Blobs so the files are never copied into one big array here, and the
// checksums are computed a slice at a time so the page never stalls.

const CHUNK = 4 * 1024 * 1024;
const UTF8_NAMES = 0x0800;
const DOS_DATE_1980 = 0x21;

const TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** The running CRC-32 of `bytes` after `crc` (start with 0). */
export function crc32(bytes: Uint8Array, crc = 0): number {
  let c = ~crc;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/** The CRC-32 of a whole blob, read in slices with a pause between them. */
async function blobCrc(blob: Blob, signal?: AbortSignal): Promise<number> {
  let crc = 0;
  for (let at = 0; at < blob.size; at += CHUNK) {
    signal?.throwIfAborted();
    crc = crc32(new Uint8Array(await blob.slice(at, at + CHUNK).arrayBuffer()), crc);
    await new Promise<void>((r) => setTimeout(r, 0));
  }
  return crc;
}

function header(sig: number, fields: [number, 2 | 4][]): Uint8Array<ArrayBuffer> {
  const size = fields.reduce((n, [, w]) => n + w, 4);
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  v.setUint32(0, sig, true);
  let at = 4;
  for (const [value, width] of fields) {
    if (width === 2) v.setUint16(at, value, true);
    else v.setUint32(at, value, true);
    at += width;
  }
  return out;
}

export type ZipEntry = { name: string; data: Blob };

/** A zip of the entries, stored uncompressed (sizes under 4 GB, which the callers' 100 MB cap guarantees). Rejects with the abort reason when `signal` fires. */
export async function storedZip(entries: readonly ZipEntry[], signal?: AbortSignal): Promise<Blob> {
  const names = entries.map((e) => new TextEncoder().encode(e.name));
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let centralSize = 0;
  for (const [i, e] of entries.entries()) {
    const crc = await blobCrc(e.data, signal);
    const local = header(0x04034b50, [
      [20, 2],
      [UTF8_NAMES, 2],
      [0, 2],
      [0, 2],
      [DOS_DATE_1980, 2],
      [crc, 4],
      [e.data.size, 4],
      [e.data.size, 4],
      [names[i].length, 2],
      [0, 2],
    ]);
    const entry = header(0x02014b50, [
      [20, 2],
      [20, 2],
      [UTF8_NAMES, 2],
      [0, 2],
      [0, 2],
      [DOS_DATE_1980, 2],
      [crc, 4],
      [e.data.size, 4],
      [e.data.size, 4],
      [names[i].length, 2],
      [0, 2],
      [0, 2],
      [0, 2],
      [0, 2],
      [0, 4],
      [offset, 4],
    ]);
    parts.push(local, names[i], e.data);
    central.push(entry, names[i]);
    offset += local.length + names[i].length + e.data.size;
    centralSize += entry.length + names[i].length;
  }
  const end = header(0x06054b50, [
    [0, 2],
    [0, 2],
    [entries.length, 2],
    [entries.length, 2],
    [centralSize, 4],
    [offset, 4],
    [0, 2],
  ]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
