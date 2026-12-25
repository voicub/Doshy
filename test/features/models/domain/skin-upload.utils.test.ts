import { describe, expect, it } from 'vitest';
import { SKIN_IMAGE } from '@/features/models/domain/model-skin.utils';
import {
  SKIN_TOO_BIG_MESSAGE,
  SKIN_WRONG_TYPE_MESSAGE,
  skinIdOf,
  skinNameOf,
  skinSourceProblem,
  skinTargetSize,
} from '@/features/models/domain/skin-upload.utils';
import { sha256Hex } from '@/core/utils/sha256.utils';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0,
]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0,
]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

describe('skinSourceProblem', () => {
  it('accepts JPEG, PNG and WebP by their first bytes', () => {
    for (const head of [JPEG, PNG, WEBP]) expect(skinSourceProblem(1000, head)).toBeNull();
  });

  it('refuses other types whatever the name or claimed type says', () => {
    expect(skinSourceProblem(1000, GIF)).toBe(SKIN_WRONG_TYPE_MESSAGE);
    expect(
      skinSourceProblem(
        1000,
        new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      ),
    ).toBe(SKIN_WRONG_TYPE_MESSAGE);
    expect(skinSourceProblem(0, new Uint8Array())).toBe(SKIN_WRONG_TYPE_MESSAGE);
  });

  it('refuses a file over 12 MB before looking at its type, and accepts exactly 12 MB', () => {
    expect(skinSourceProblem(SKIN_IMAGE.maxSourceBytes + 1, JPEG)).toBe(SKIN_TOO_BIG_MESSAGE);
    expect(skinSourceProblem(SKIN_IMAGE.maxSourceBytes, JPEG)).toBeNull();
    expect(skinSourceProblem(SKIN_IMAGE.maxSourceBytes + 1, GIF)).toBe(SKIN_TOO_BIG_MESSAGE);
  });

  it('says it in plain words without dashes', () => {
    for (const m of [SKIN_TOO_BIG_MESSAGE, SKIN_WRONG_TYPE_MESSAGE])
      expect(m).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('skinTargetSize', () => {
  it('scales the longest side down to the cap and keeps the ratio', () => {
    expect(skinTargetSize(4096, 1024)).toEqual({ w: SKIN_IMAGE.maxPx, h: 512 });
    expect(skinTargetSize(1000, 8000)).toEqual({ w: 256, h: SKIN_IMAGE.maxPx });
  });

  it('never enlarges a small picture', () => {
    expect(skinTargetSize(640, 480)).toEqual({ w: 640, h: 480 });
    expect(skinTargetSize(SKIN_IMAGE.maxPx, SKIN_IMAGE.maxPx)).toEqual({
      w: SKIN_IMAGE.maxPx,
      h: SKIN_IMAGE.maxPx,
    });
  });

  it('keeps at least one pixel each way', () => {
    expect(skinTargetSize(100000, 1)).toEqual({ w: SKIN_IMAGE.maxPx, h: 1 });
  });
});

describe('skinIdOf', () => {
  it('is "skin-" and the first 24 hex digits of the hash, and matches the id rule', () => {
    const id = skinIdOf(sha256Hex(new TextEncoder().encode('abc')));
    expect(id).toBe('skin-ba7816bf8f01cfea414140de');
    expect(SKIN_IMAGE.idRe.test(id)).toBe(true);
  });

  it('gives the same id for the same bytes and another for other bytes', () => {
    const a = skinIdOf(sha256Hex(JPEG));
    expect(skinIdOf(sha256Hex(JPEG.slice()))).toBe(a);
    expect(skinIdOf(sha256Hex(PNG))).not.toBe(a);
  });
});

describe('skinNameOf', () => {
  it('drops the folder and the extension', () => {
    expect(skinNameOf('C:\\pics\\Oak veneer.JPG')).toBe('Oak veneer');
    expect(skinNameOf('/tmp/a/b/wall.webp')).toBe('wall');
  });

  it('removes control and markup characters and keeps it short', () => {
    expect(skinNameOf('<b>"x"\u0007.png')).toBe('b x');
    expect(skinNameOf(`${'a'.repeat(200)}.png`).length).toBe(60);
  });

  it('falls back to "Picture" when nothing is left', () => {
    expect(skinNameOf('.png')).toBe('Picture');
    expect(skinNameOf('')).toBe('Picture');
  });
});
