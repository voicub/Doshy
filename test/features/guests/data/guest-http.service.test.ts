import { describe, expect, it, vi } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { IDatabaseService } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { GuestHttpService } from '@/features/guests/data/guest-http.service';
import { GuestError } from '@/features/guests/domain/guest.errors';

const database = { scopeOf: () => SHARED_SCOPE } as unknown as IDatabaseService;
const http = new GuestHttpService(database);
const req = (url = 'http://doshy.test/api/guest/x/plan', headers: Record<string, string> = {}) => new Request(url, { headers });

/** The privacy headers every guest answer carries, success or not. */
function expectPrivate(res: Response) {
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('referrer-policy')).toBe('no-referrer');
}

describe('GuestHttpService', () => {
  describe('handle', () => {
    it('hands the scope and the caller of the request to the route', async () => {
      let seen: unknown;
      await http.handle(req('https://doshy.test/x', { 'x-forwarded-for': '198.51.100.7, 203.0.113.9', cookie: 'a=1' }), (ctx) => {
        seen = ctx;
        return http.json({});
      });

      expect(seen).toEqual({ scope: SHARED_SCOPE, caller: { address: '203.0.113.9', cookie: 'a=1', secure: true } });
    });

    it('knows a request behind a proxy came over https', async () => {
      let secure: boolean | undefined;
      await http.handle(req('http://doshy.test/x', { 'x-forwarded-proto': 'https' }), ({ caller }) => ((secure = caller.secure), http.json({})));

      expect(secure).toBe(true);
    });

    it('turns a refusal that waits into a plain reply with Retry-After', async () => {
      const res = await http.handle(req(), () => {
        throw new GuestError(429, 'locked', 'Too many wrong PINs.', 900);
      });

      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('900');
      expect(await res.json()).toEqual({ error: 'Too many wrong PINs.', code: 'locked' });
      expectPrivate(res);
    });

    it('turns any other refusal into its plain reply', async () => {
      const res = await http.handle(req(), () => {
        throw new HttpError(404, 'not_found', 'This link does not work (any more).');
      });

      expect(res.status).toBe(404);
      expect(res.headers.get('retry-after')).toBeNull();
      expectPrivate(res);
    });

    it('answers a surprise with a 500 that says nothing about the link', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const res = await http.handle(req(), () => {
        throw new Error('SELECT * FROM guest_links WHERE token = AbCdEfGhIjKlMnOpQrStUv');
      });

      expect(res.status).toBe(500);
      const text = await res.text();
      expect(text).not.toMatch(/SELECT|AbCdEf/);
      expect(log).toHaveBeenCalledWith('doshy guest: unexpected error');
      expectPrivate(res);
    });
  });

  describe('replies', () => {
    it('carries the privacy headers on a JSON answer and on already serialised text', async () => {
      expectPrivate(http.json({ a: 1 }));
      const text = http.jsonText('{"a":1}');
      expectPrivate(text);
      expect(text.headers.get('content-type')).toBe('application/json');
      expect(await text.text()).toBe('{"a":1}');
    });

    it('serves a file sandboxed, with its type and size', async () => {
      const res = http.file({ data: new Uint8Array([1, 2, 3]), mime: 'model/gltf-binary', size: 3 });

      expectPrivate(res);
      expect(res.headers.get('content-type')).toBe('model/gltf-binary');
      expect(res.headers.get('content-length')).toBe('3');
      expect(res.headers.get('content-security-policy')).toMatch(/sandbox/);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    });
  });

  describe('checkSameOrigin', () => {
    it('refuses a change that came from another site', () => {
      const cross = new Request('http://doshy.test/x', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } });

      expect(() => http.checkSameOrigin(cross)).toThrow(expect.objectContaining({ status: 403 }));
    });
  });
});
