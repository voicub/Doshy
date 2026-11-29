import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestApiHttpRepository } from '@/features/guests/data/guest-api.http.repository';
import { MaterialFileHttpRepository } from '@/features/scene3d/data/material-file.http.repository';
import { FakeGuestApiClient } from '@test/features/guests/domain/guest-api.http.repository.fake';

const BYTES = new Uint8Array([1, 2, 3]).buffer;
const TOKEN = 'A'.repeat(22);

describe('MaterialFileHttpRepository', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  describe('on the owner page', () => {
    beforeEach(() => vi.stubGlobal('location', { pathname: '/' }));

    it('reads the stored file from this server', async () => {
      fetchMock.mockResolvedValue(new Response(BYTES, { headers: { 'content-type': 'application/octet-stream' } }));
      const file = await new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('mat 1');
      expect(fetchMock.mock.calls[0][0]).toBe('/api/db/resources/mat%201');
      expect(new Uint8Array(file?.buf ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3]));
    });

    it('answers null when the server no longer has the file', async () => {
      fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));
      expect(await new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('gone')).toBeNull();
    });

    it('rejects when the server cannot be reached', async () => {
      fetchMock.mockRejectedValue(new Error('offline'));
      await expect(new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('m')).rejects.toThrow();
    });
  });

  describe('on a guest page', () => {
    beforeEach(() => vi.stubGlobal('location', { pathname: `/view/${TOKEN}` }));

    it('reads the file from the link own route', async () => {
      fetchMock.mockResolvedValue(new Response(BYTES, { headers: { 'content-type': 'model/gltf-binary' } }));
      const file = await new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('mat-1');
      expect(fetchMock.mock.calls[0][0]).toBe(`/api/guest/${TOKEN}/resource/mat-1`);
      expect(file?.buf.byteLength).toBe(3);
    });

    it('answers null when the link does not serve it', async () => {
      fetchMock.mockResolvedValue(new Response('', { status: 404 }));
      expect(await new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('mat-1')).toBeNull();
    });

    it('answers null on a view page without a valid token', async () => {
      vi.stubGlobal('location', { pathname: '/view/short' });
      expect(await new MaterialFileHttpRepository(new GuestApiHttpRepository()).read('mat-1')).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('asks the guest client for the file with the token of the address', async () => {
      const guests = new FakeGuestApiClient();
      guests.models.set('mat-1', { ext: 'glb', buf: BYTES });
      const file = await new MaterialFileHttpRepository(guests).read('mat-1');
      expect(guests.callsTo('fetchModel')[0].args).toEqual([TOKEN, 'mat-1']);
      expect(file?.buf.byteLength).toBe(3);
    });
  });
});
