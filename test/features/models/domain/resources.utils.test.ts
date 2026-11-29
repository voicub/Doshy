import { describe, expect, it } from 'vitest';
import { HttpError } from '@/core/services/http/http.errors';
import { MAX_META_BYTES, MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';
import {
  checkNewResource,
  maxBytesOf,
  parseResourceHead,
} from '@/features/models/domain/resources.utils';
import { MAX_FLOOR_PHOTO_BYTES } from '@/features/floor-photo/domain/floor-photo.model';

const refused = (status: number, code: string) => expect.objectContaining({ status, code });
const model = (over: Partial<Parameters<typeof checkNewResource>[0]> = {}) => ({
  id: 'm_1',
  kind: 'model',
  mime: 'model/gltf-binary',
  data: new Uint8Array([1, 2, 3]),
  ...over,
});

describe('parseResourceHead', () => {
  const head = (query: string) => parseResourceHead(new URLSearchParams(query));

  it('reads id, kind, name and the details', () => {
    expect(head('id=m_1&kind=model&name=Sofa&meta=%7B%22ext%22%3A%22glb%22%7D')).toEqual({
      id: 'm_1',
      kind: 'model',
      name: 'Sofa',
      meta: { ext: 'glb' },
    });
  });

  it('refuses a request that does not say which resource it is', () => {
    expect(() => head('kind=model')).toThrow(refused(400, 'bad_request'));
    expect(() => head('id=m_1')).toThrow(HttpError);
  });

  it('refuses details that are not JSON, and ignores details that are too long', () => {
    expect(() => head('id=a&kind=model&meta=%7Bnope')).toThrow(HttpError);
    const long = encodeURIComponent(JSON.stringify({ x: 'y'.repeat(MAX_META_BYTES) }));
    expect(head(`id=a&kind=model&meta=${long}`).meta).toBeUndefined();
  });
});

describe('maxBytesOf', () => {
  it('stops a floor texture early and gives every other kind the general limit', () => {
    expect(maxBytesOf('floor-photo')).toBe(MAX_FLOOR_PHOTO_BYTES);
    expect(maxBytesOf('model')).toBe(MAX_RESOURCE_BYTES);
  });
});

describe('checkNewResource', () => {
  it('returns the plain type, the name with its whitespace tidied and the details as JSON text', () => {
    expect(
      checkNewResource(
        model({
          mime: 'Model/GLTF-Binary; charset=x',
          name: '  Big\nSofa  ',
          meta: { ext: 'glb' },
        }),
      ),
    ).toEqual({ mime: 'model/gltf-binary', name: 'Big Sofa', meta: '{"ext":"glb"}' });
  });

  it('names the resource after its id when no name came', () => {
    expect(checkNewResource(model()).name).toBe('m_1');
  });

  it.each([
    ['an id with a slash', model({ id: 'a/b' }), 400, 'bad_id'],
    ['a kind nobody knows', model({ kind: 'script' }), 400, 'bad_kind'],
    ['a type the kind does not take', model({ mime: 'image/png' }), 415, 'bad_type'],
    ['an empty file', model({ data: new Uint8Array(0) }), 400, 'empty'],
    [
      'a file over the limit',
      model({ data: new Uint8Array(MAX_RESOURCE_BYTES + 1) }),
      413,
      'too_big',
    ],
    ['details that are not an object', model({ meta: [1] }), 400, 'bad_meta'],
    ['details over the limit', model({ meta: { x: 'y'.repeat(MAX_META_BYTES) } }), 400, 'bad_meta'],
  ])('refuses %s', (_name, input, status, code) => {
    expect(() => checkNewResource(input)).toThrow(refused(status, code));
  });

  it('checks a floor texture by its first bytes, never by the type the sender claims', () => {
    const notPng = model({
      kind: 'floor-photo',
      mime: 'image/png',
      data: new Uint8Array(40).fill(7),
    });
    expect(() => checkNewResource(notPng)).toThrow(refused(415, 'bad_type'));
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(checkNewResource({ ...notPng, data: png }).mime).toBe('image/png');
  });

  it('refuses a lighting picture that is not Radiance and a texture this app cannot read', () => {
    const junk = new Uint8Array(32).fill(1);
    expect(() =>
      checkNewResource(model({ kind: 'hdri', mime: 'application/octet-stream', data: junk })),
    ).toThrow(refused(415, 'bad_type'));
    expect(() =>
      checkNewResource(model({ kind: 'material', mime: 'application/octet-stream', data: junk })),
    ).toThrow(refused(415, 'bad_type'));
  });
});
