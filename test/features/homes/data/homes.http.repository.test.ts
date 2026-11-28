import { describe, expect, it, vi } from 'vitest';
import { HomesHttpRepository } from '@/features/homes/data/homes.http.repository';
import { HomesError } from '@/features/homes/domain/homes.errors';
import { makeHome, makeHomesAnswer } from '@test/features/homes/domain/home.fixture';

type Sent = { url: string; init: RequestInit };

/** Stubs `fetch` with the replies in order and records what was sent. */
function stubFetch(...replies: (Response | Error)[]) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      const next = replies.shift() ?? Response.json({});
      if (next instanceof Error) throw next;
      return next;
    }),
  );
  return sent;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const bodyOf = (sent: Sent) => JSON.parse(String(sent.init.body));

describe('HomesHttpRepository', () => {
  const repo = new HomesHttpRepository();

  describe('list', () => {
    it('reads the homes without caching', async () => {
      const answer = makeHomesAnswer({ homes: [makeHome()] });
      const sent = stubFetch(json(answer));
      expect(await repo.list()).toEqual(answer);
      expect(sent[0].url).toBe('/api/db/connections');
      expect(sent[0].init.cache).toBe('no-store');
    });
  });

  describe('writes', () => {
    it('adds a home with a JSON body', async () => {
      const home = makeHome();
      const sent = stubFetch(json({ home }, 201));
      const input = { name: 'Holiday house', url: 'http://192.168.7.5:8123', token: 'abc' };
      expect(await repo.add(input)).toEqual({ home });
      expect(sent[0].url).toBe('/api/db/connections');
      expect(sent[0].init.method).toBe('POST');
      expect(new Headers(sent[0].init.headers).get('content-type')).toBe('application/json');
      expect(bodyOf(sent[0])).toEqual(input);
    });

    it('patches one home by id', async () => {
      const sent = stubFetch(json({ home: makeHome({ name: 'Cabin' }) }));
      await repo.patch('abc123def', { name: 'Cabin' });
      expect(sent[0].url).toBe('/api/db/connections/abc123def');
      expect(sent[0].init.method).toBe('PATCH');
      expect(bodyOf(sent[0])).toEqual({ name: 'Cabin' });
    });

    it('removes a home, and asks to move its plans only when told to', async () => {
      const sent = stubFetch(json({ ok: true }), json({ ok: true }));
      await repo.remove('abc123def', false);
      await repo.remove('abc123def', true);
      expect(sent.map((s) => s.url)).toEqual([
        '/api/db/connections/abc123def',
        '/api/db/connections/abc123def?movePlans=1',
      ]);
      expect(sent[0].init.method).toBe('DELETE');
    });

    it('tries an address or a saved home', async () => {
      const sent = stubFetch(json({ ok: true, version: '2025.1.0', locationName: 'Home' }));
      expect(await repo.test({ id: 'abc123def' })).toEqual({
        ok: true,
        version: '2025.1.0',
        locationName: 'Home',
      });
      expect(sent[0].url).toBe('/api/db/connections/test');
      expect(bodyOf(sent[0])).toEqual({ id: 'abc123def' });
    });
  });

  describe('failures', () => {
    it('takes the plain sentence and the code of a refusal', async () => {
      stubFetch(json({ error: 'Another home already has that name.', code: 'name_taken' }, 409));
      await expect(repo.add({ name: 'x', url: 'http://a', token: 't' })).rejects.toMatchObject({
        status: 409,
        code: 'name_taken',
        message: 'Another home already has that name.',
      });
    });

    it('says what happened when the refusal has no usable body', async () => {
      stubFetch(new Response('<html>', { status: 502 }));
      const error = await repo.list().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(HomesError);
      expect(error).toMatchObject({ status: 502, code: 'error', message: 'The server answered 502.' });
    });

    it('reports an unreachable server as offline', async () => {
      stubFetch(new TypeError('fetch failed'));
      await expect(repo.list()).rejects.toMatchObject({
        status: 0,
        code: 'offline',
        message: 'The Doshy server cannot be reached.',
      });
    });
  });
});
