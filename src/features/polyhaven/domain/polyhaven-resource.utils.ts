import { sha256Hex } from '@/core/utils/sha256.utils';
import type { PhItem } from '@/features/polyhaven/domain/polyhaven.utils';

/** The preview picture's address on this server (kept by the browser and by the server's disk cache). */
export const thumbSrc = (item: Pick<PhItem, 'id' | 'v'>, size: 128 | 256 = 256): string =>
  `/api/polyhaven/thumb?id=${encodeURIComponent(item.id)}&w=${size}${item.v ? `&v=${item.v}` : ''}`;

/** The resource id of a downloaded file: a short kind prefix and the first 24 hex digits of the SHA-256 of its bytes, so the same file is stored once however it was reached. */
export async function resourceIdFor(prefix: 'hdri' | 'mat', bytes: ArrayBuffer): Promise<string> {
  const hex = globalThis.crypto?.subtle
    ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('')
    : sha256Hex(new Uint8Array(bytes));
  return `${prefix}-${hex.slice(0, 24)}`;
}
