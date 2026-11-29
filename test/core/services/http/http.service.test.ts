import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb } from '@/core/services/db/connection.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { HttpService } from '@/core/services/http/http.service';

const request = (init: RequestInit = {}) =>
  new Request('http://doshy.local/api/x', { method: 'GET', ...init });

describe('HttpService', () => {
  const http = new HttpService();
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'doshy-http-'));
    vi.stubEnv('HOUSEY_DB_PATH', join(dir, 'housey.db'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    closeDb();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('gives the callback the scope of the request and returns its reply', async () => {
    const res = await http.handle(
      request({ headers: { 'x-housey-test': 'abcdefgh1234' } }),
      {},
      (scope) => http.reply({ scope }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ scope: { test: 'abcdefgh1234' } });
  });

  it('refuses a request from another site before the callback runs', async () => {
    const fn = vi.fn();
    const res = await http.handle(
      request({ method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } }),
      { write: true },
      fn,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'forbidden' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('turns an HttpError into its plain reply and anything else into a 500 that leaks nothing', async () => {
    const known = await http.handle(request(), {}, () => {
      throw new HttpError(404, 'gone', 'That plan is gone.');
    });
    expect(known.status).toBe(404);
    expect(await known.json()).toEqual({ error: 'That plan is gone.', code: 'gone' });

    const unknown = await http.handle(request(), {}, () => {
      throw new Error('SQLITE_ERROR: no such table /home/me/secret.db');
    });
    expect(unknown.status).toBe(500);
    const body = await unknown.text();
    expect(body).toContain('server_error');
    expect(body).not.toContain('SQLITE');
  });

  it('answers a bad test header with a 400', async () => {
    const res = await http.handle(request({ headers: { 'x-housey-test': 'no' } }), {}, () =>
      http.reply({}),
    );
    expect(res.status).toBe(400);
  });

  it('refuse answers a cross-site request and lets a same-origin one go on', () => {
    expect(http.refuse(request({ headers: { 'sec-fetch-site': 'cross-site' } }))?.status).toBe(403);
    expect(http.refuse(request({ headers: { 'sec-fetch-site': 'same-origin' } }))).toBeNull();
  });

  it('readBytes gives the type and bytes of an allowed upload and refuses a wrong type (415) or a large body (413)', async () => {
    const upload = (type: string, body: string) =>
      request({ method: 'PUT', body, headers: { 'content-type': type } });
    const ok = await http.readBytes(upload('image/webp', 'abc'), ['image/webp'], 10);
    expect(ok.type).toBe('image/webp');
    expect(ok.data.toString()).toBe('abc');
    await expect(
      http.readBytes(upload('text/plain', 'abc'), ['image/webp'], 10),
    ).rejects.toMatchObject({ status: 415 });
    await expect(
      http.readBytes(upload('image/webp', 'x'.repeat(11)), ['image/webp'], 10),
    ).rejects.toMatchObject({ status: 413 });
  });

  it('replies with JSON that is never cached', async () => {
    const res = http.reply({ a: 1 }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await http.replyRaw('{"a":1}').json()).toEqual({ a: 1 });
  });

  it('refuses a body that is not JSON', async () => {
    const bad = request({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{nope',
    });
    await expect(http.readJson(bad, 1024)).rejects.toMatchObject({ status: 400, code: 'bad_json' });
  });
});
