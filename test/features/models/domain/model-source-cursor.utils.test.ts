import { describe, expect, it } from 'vitest';
import {
  MAX_PACKED_CURSOR,
  MAX_SOURCE_CURSOR,
  packCursors,
  unpackCursors,
} from '@/features/models/domain/model-source-cursor.utils';

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

describe('packed cursors', () => {
  it('gives back what was packed', () => {
    const cursors = {
      sketchfab: 'https://api.sketchfab.com/v3/search?cursor=abc==',
      polyhaven: '2',
    };
    expect(unpackCursors(packCursors(cursors))).toEqual(cursors);
  });

  it('packs into url safe text', () => {
    expect(packCursors({ polypizza: '~?&=/+ é' })).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('stays within 1500 characters by dropping the longest links first', () => {
    const long = 'x'.repeat(MAX_SOURCE_CURSOR);
    const packed = packCursors({
      sketchfab: long,
      polyhaven: long,
      polypizza: long,
      nasa: long,
      khronos: 'k',
    });
    expect(packed.length).toBeLessThanOrEqual(MAX_PACKED_CURSOR);
    const kept = unpackCursors(packed) ?? {};
    expect(kept.khronos).toBe('k');
    expect(Object.keys(kept).length).toBeLessThan(5);
    expect(Object.keys(kept).length).toBeGreaterThan(1);
  });

  it('leaves out a link longer than 400 characters and packs nothing for nothing', () => {
    expect(packCursors({ nasa: 'x'.repeat(MAX_SOURCE_CURSOR + 1) })).toBe('');
    expect(packCursors({})).toBe('');
  });

  it.each([
    ['empty text', ''],
    ['text that is not base64url', 'a b!'],
    ['text over the limit', 'A'.repeat(MAX_PACKED_CURSOR + 1)],
    ['not JSON', Buffer.from('nope').toString('base64url')],
    ['a list', b64(['a'])],
    ['an empty object', b64({})],
    ['an unknown library', b64({ bogus: 'x' })],
    ['"all" as a library', b64({ all: 'x' })],
    ['a library that cannot be searched', b64({ url: 'x' })],
    ['a link that is not text', b64({ nasa: 5 })],
    ['an empty link', b64({ nasa: '' })],
    ['a link over 400 characters', b64({ nasa: 'x'.repeat(MAX_SOURCE_CURSOR + 1) })],
  ])('does not unpack %s', (_name, text) => {
    expect(unpackCursors(text)).toBeNull();
  });
});
