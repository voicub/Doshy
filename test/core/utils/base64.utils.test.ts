import { describe, expect, it } from 'vitest';
import { fromBase64, toBase64 } from '@/core/utils/base64.utils';

describe('base64 utils', () => {
  it('keeps model bytes intact on the trip into an exported plan and back, whatever their size', () => {
    const bytes = new Uint8Array(100_003).map((_, i) => (i * 31 + 7) & 255); // bigger than one encoding chunk, odd length

    const back = new Uint8Array(fromBase64(toBase64(bytes.buffer)));

    expect(back).toEqual(bytes);
  });

  it('encodes the empty buffer as the empty text', () => {
    expect(toBase64(new ArrayBuffer(0))).toBe('');
    expect(fromBase64('').byteLength).toBe(0);
  });
});
