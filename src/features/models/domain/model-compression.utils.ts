import { isRecord } from '@/core/utils/guards.utils';
import { list } from './untrusted-json.utils';

// Which compression a glTF file declares. A model made by an exporter that shrinks files (glTF-Transform, gltf-pipeline, Sketchfab's own, IKEA's product models)
// lists `KHR_draco_mesh_compression` or `EXT_meshopt_compression` as required. The server never decodes (it validates the structure and passes the bytes on); the browser
// decodes with the decoders of the `three` package (`model-loader.utils.ts`). KTX2 pictures (`KHR_texture_basisu`) are the one compression this app cannot read: they
// are transcoded to graphics card formats, which the optimiser can neither resize nor re-encode as JPEG. Pure.

export type Compression = { draco: boolean; meshopt: boolean; ktx2: boolean };

const NONE: Compression = { draco: false, meshopt: false, ktx2: false };
const MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
/** The JSON chunk of a model is read in full only up to this size; a bigger one is not a model somebody exported by hand. */
const MAX_JSON_BYTES = 64 * 1024 * 1024;

/** The compression a glTF JSON object declares as used or required (`extensionsUsed` and `extensionsRequired`). */
export function compressionOf(json: unknown): Compression {
  if (!isRecord(json)) return NONE;
  const names = [...list(json.extensionsUsed), ...list(json.extensionsRequired)].map(String);
  const has = (re: RegExp) => names.some((n) => re.test(n));
  return {
    draco: has(/^KHR_draco_mesh_compression$/),
    meshopt: has(/^(EXT|KHR)_meshopt_compression$/),
    ktx2: has(/^(KHR_texture_basisu|EXT_texture_basisu)$/),
  };
}

/** The compression a binary glTF declares, read from its JSON chunk only (the binary part is never touched); none for anything that is not a GLB. */
export function compressionOfGlb(buf: ArrayBuffer | Uint8Array): Compression {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.byteLength < 20) return NONE;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0, true) !== MAGIC || v.getUint32(16, true) !== CHUNK_JSON) return NONE;
  const length = v.getUint32(12, true);
  if (length > MAX_JSON_BYTES || 20 + length > bytes.byteLength) return NONE;
  try {
    return compressionOf(JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))));
  } catch {
    return NONE;
  }
}

/** Whether the browser has to decode something before it can read this model. */
export const needsDecoder = (c: Compression): boolean => c.draco || c.meshopt;

/**
 * Whether a file is a model the browser has to decode before it can be kept (Draco or meshopt geometry): such a file is shrunk and re-saved uncompressed by the
 * finder's import, so a stored model never needs the decoder again. Reads only the JSON chunk; anything that is not a binary glTF answers false.
 */
export async function blobNeedsDecoding(file: Blob): Promise<boolean> {
  const head = new DataView(await file.slice(0, 20).arrayBuffer());
  if (head.byteLength < 20 || head.getUint32(0, true) !== MAGIC) return false;
  const end = 20 + Math.min(head.getUint32(12, true), MAX_JSON_BYTES);
  return needsDecoder(compressionOfGlb(new Uint8Array(await file.slice(0, end).arrayBuffer())));
}
