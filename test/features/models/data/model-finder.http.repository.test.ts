import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelFinderHttpRepository } from '@/features/models/data/model-finder.http.repository';
import { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import { emptyFileCredit } from '@/features/models/domain/model-file-credit.utils';
import { makeAttribution } from '@test/features/models/domain/finder-hit.fixture';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init });

/** The `x-housey-model` header the server sends with a model: base64 of the JSON. */
const metaHeader = (meta: unknown) => Buffer.from(JSON.stringify(meta)).toString('base64');

const stubFetch = (reply: () => Response | Promise<Response>) => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => reply());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const query = { source: 'all' as const, q: 'oak', license: 'cc0' as const, maxTriangles: 10_000, pbr: false };

afterEach(() => vi.unstubAllGlobals());

describe('ModelFinderHttpRepository.search', () => {
  it('asks the home scope with the words, the chip, the options and the cursor', async () => {
    const page = { hits: [], next: 'c2', canDownload: true, sources: [] };
    const fetchMock = stubFetch(() => json(page));
    const repo = new ModelFinderHttpRepository();

    expect(await repo.search({ ...query, filter: 'tables', pbr: true, cursor: 'c1' })).toEqual(page);

    const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://x');
    expect(url.pathname).toBe('/api/models/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      scope: 'home',
      source: 'all',
      q: 'oak',
      filter: 'tables',
      lic: 'cc0',
      maxTris: '10000',
      pbr: '1',
      cursor: 'c1',
    });
  });

  it('turns the error of the server into a ModelFinderError with its code and steps', async () => {
    stubFetch(() =>
      json(
        { error: { code: 'rate_limited', message: 'Slow down.', steps: ['wait'] } },
        { status: 429 },
      ),
    );
    const err = await new ModelFinderHttpRepository().search(query).catch((e) => e);
    expect(err).toBeInstanceOf(ModelFinderError);
    expect(err).toMatchObject({ code: 'rate_limited', message: 'Slow down.', steps: ['wait'] });
  });

  it('says the model library did not answer when the failure is not our JSON error', async () => {
    stubFetch(() => new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(new ModelFinderHttpRepository().search(query)).rejects.toMatchObject({
      code: 'upstream',
    });
  });

  it('says the server cannot be reached when the request itself fails', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(new ModelFinderHttpRepository().search(query)).rejects.toMatchObject({
      code: 'offline',
    });
  });

  it('lets a cancelled search through as the browser abort, not as an offline error', async () => {
    stubFetch(() => Promise.reject(new DOMException('cancelled', 'AbortError')));
    const err = await new ModelFinderHttpRepository().search(query).catch((e) => e);
    expect(err).not.toBeInstanceOf(ModelFinderError);
    expect(err.name).toBe('AbortError');
  });
});

describe('ModelFinderHttpRepository.download', () => {
  it('posts the uid and returns the file with the credits from the header', async () => {
    const attribution = makeAttribution();
    const report = { triangles: 5, materials: 1, textures: 0, bytes: 3 };
    const fetchMock = stubFetch(
      () =>
        new Response(new Uint8Array([7, 8, 9]), {
          headers: { 'x-housey-model': metaHeader({ attribution, report }) },
        }),
    );

    const out = await new ModelFinderHttpRepository().download({ source: 'polyhaven', uid: 'abc' });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/models/import');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ source: 'polyhaven', uid: 'abc' });
    expect(new Uint8Array(out.buf)).toEqual(new Uint8Array([7, 8, 9]));
    expect(out).toMatchObject({ attribution, report });
  });

  it('refuses a download that came without its credits', async () => {
    stubFetch(() => new Response(new Uint8Array([1])));
    await expect(new ModelFinderHttpRepository().download({ source: 'sketchfab', uid: 'abc' })).rejects.toMatchObject({
      code: 'upstream',
    });
  });

  it('passes the refusal of the server on (no token)', async () => {
    stubFetch(() =>
      json({ error: { code: 'needs_token', message: 'Add a token.' } }, { status: 403 }),
    );
    await expect(new ModelFinderHttpRepository().download({ source: 'sketchfab', uid: 'abc' })).rejects.toMatchObject({
      code: 'needs_token',
    });
  });
});

describe('ModelFinderHttpRepository.upload', () => {
  const credit = { ...emptyFileCredit('Oak table'), author: 'Ana', confirmed: true };
  const blob = () => new Blob([new Uint8Array([1, 2, 3])]);

  it('posts the file as octet-stream with the credit in the query and returns the file with its credits', async () => {
    const attribution = makeAttribution({ source: 'file' });
    const report = { triangles: 5, materials: 1, textures: 0, bytes: 3 };
    const fetchMock = stubFetch(
      () =>
        new Response(new Uint8Array([7, 8, 9]), {
          headers: { 'x-housey-model': metaHeader({ attribution, report }) },
        }),
    );
    const file = blob();

    const out = await new ModelFinderHttpRepository().upload(file, credit);

    const [url, init] = fetchMock.mock.calls[0];
    const parsed = new URL(String(url), 'http://x');
    expect(parsed.pathname).toBe('/api/models/file');
    expect(Object.fromEntries(parsed.searchParams)).toMatchObject({
      name: 'Oak table',
      author: 'Ana',
      license: 'other',
      licenseLabel: 'My own file',
      confirmed: '1',
    });
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/octet-stream' });
    expect(init?.body).toBe(file);
    expect(new Uint8Array(out.buf)).toEqual(new Uint8Array([7, 8, 9]));
    expect(out).toMatchObject({ attribution, report });
  });

  it('sends a name with Romanian letters and brackets encoded in the query and reads it back from the base64 header', async () => {
    const name = 'HEKTAR Lampadar 3 spoturi - gri închis (20393600)';
    const attribution = makeAttribution({ source: 'file', name });
    const report = { triangles: 5, materials: 1, textures: 0, bytes: 3 };
    const fetchMock = stubFetch(
      () =>
        new Response(new Uint8Array([7]), {
          headers: { 'x-housey-model': metaHeader({ attribution, report }) },
        }),
    );

    const out = await new ModelFinderHttpRepository().upload(blob(), { ...credit, name });

    const parsed = new URL(String(fetchMock.mock.calls[0][0]), 'http://x');
    expect(parsed.searchParams.get('name')).toBe(name);
    expect(parsed.search).toMatch(/^[\x20-\x7e]*$/); // the address itself is plain ASCII
    expect(out.attribution.name).toBe(name);
  });

  it('turns a refusal of the use case into a ModelFinderError with its code and message', async () => {
    stubFetch(() =>
      json({ error: { code: 'invalid_model', message: 'Not a model.' } }, { status: 422 }),
    );

    const err = await new ModelFinderHttpRepository().upload(blob(), credit).catch((e) => e);

    expect(err).toBeInstanceOf(ModelFinderError);
    expect(err).toMatchObject({ code: 'invalid_model', message: 'Not a model.' });
  });

  it('reads the plain sentence of the shared guard for a too large file as too_big', async () => {
    const sentence = 'That is too large to send (100 MB at most).';
    stubFetch(() => json({ error: sentence, code: 'too_big' }, { status: 413 }));

    const err = await new ModelFinderHttpRepository().upload(blob(), credit).catch((e) => e);

    expect(err).toMatchObject({ code: 'too_big', message: sentence });
  });

  it('reads the plain sentence of the shared guard for too many requests as rate_limited', async () => {
    stubFetch(() => json({ error: 'Slow down.', code: 'rate_limited' }, { status: 429 }));

    await expect(new ModelFinderHttpRepository().upload(blob(), credit)).rejects.toMatchObject({
      code: 'rate_limited',
      message: 'Slow down.',
    });
  });

  it('says the server cannot be reached when the request fails', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(new ModelFinderHttpRepository().upload(blob(), credit)).rejects.toMatchObject({
      code: 'offline',
    });
  });

  it('refuses a reply that came without its credits', async () => {
    stubFetch(() => new Response(new Uint8Array([1])));

    await expect(new ModelFinderHttpRepository().upload(blob(), credit)).rejects.toMatchObject({
      code: 'upstream',
    });
  });
});

describe('ModelFinderHttpRepository.status', () => {
  it('returns the list of libraries and whether each can be used', async () => {
    const sources = [
      { id: 'sketchfab', ready: false },
      { id: 'polyhaven', ready: true },
    ];
    const fetchMock = stubFetch(() => json({ tokenConfigured: false, sources }));
    expect(await new ModelFinderHttpRepository().status()).toEqual(sources);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/models/status');
  });

  it('treats an older reply without the list as Sketchfab only', async () => {
    stubFetch(() => json({ tokenConfigured: true }));
    expect(await new ModelFinderHttpRepository().status()).toEqual([
      { id: 'sketchfab', ready: true },
    ]);
  });
});
