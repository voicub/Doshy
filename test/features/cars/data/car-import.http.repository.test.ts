import { afterEach, describe, expect, it, vi } from 'vitest';
import { CarImportHttpRepository } from '@/features/cars/data/car-import.http.repository';
import { FinderError } from '@/features/cars/domain/car-import.errors';
import { makeAttribution } from '@test/features/cars/domain/car-model.fixture';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, ...init });

/** The `x-housey-model` header the server sends with a model: base64 of the JSON. */
const metaHeader = (meta: unknown) => Buffer.from(JSON.stringify(meta)).toString('base64');

const stubFetch = (reply: () => Response | Promise<Response>) => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => reply());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => vi.unstubAllGlobals());

describe('CarImportHttpRepository.search', () => {
  it('asks for the query, the cursor and the heavy models only when set', async () => {
    const page = { hits: [], next: 'c2', canDownload: true };
    const fetchMock = stubFetch(() => json(page));
    const repo = new CarImportHttpRepository();

    expect(await repo.search('golf', { cursor: 'c1', heavy: true })).toEqual(page);
    await repo.search('polo', { heavy: false });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/models/search?q=golf&cursor=c1&heavy=1');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/models/search?q=polo');
  });

  it('turns the error of the server into a FinderError with its code and steps', async () => {
    stubFetch(() =>
      json(
        { error: { code: 'needs_token', message: 'Add a token.', steps: ['one', 'two'] } },
        { status: 403 },
      ),
    );
    const err = await new CarImportHttpRepository().search('golf', { heavy: false }).catch((e) => e);
    expect(err).toBeInstanceOf(FinderError);
    expect(err).toMatchObject({ code: 'needs_token', message: 'Add a token.', steps: ['one', 'two'] });
  });

  it('says the model library did not answer when the failure is not our JSON error', async () => {
    stubFetch(() => new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(new CarImportHttpRepository().search('golf', { heavy: false })).rejects.toMatchObject({
      code: 'upstream',
    });
  });

  it('says the server cannot be reached when the request itself fails', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(new CarImportHttpRepository().search('golf', { heavy: false })).rejects.toMatchObject({
      code: 'offline',
    });
  });

  it('lets a cancelled search through as the browser abort, not as an offline error', async () => {
    stubFetch(() => Promise.reject(new DOMException('cancelled', 'AbortError')));
    const err = await new CarImportHttpRepository().search('golf', { heavy: false }).catch((e) => e);
    expect(err).not.toBeInstanceOf(FinderError);
    expect(err.name).toBe('AbortError');
  });
});

describe('CarImportHttpRepository.download', () => {
  it('posts the uid and returns the file with the credits from the header', async () => {
    const attribution = makeAttribution();
    const report = { triangles: 5, materials: 1, textures: 0, bytes: 3 };
    const fetchMock = stubFetch(
      () =>
        new Response(new Uint8Array([7, 8, 9]), {
          headers: { 'x-housey-model': metaHeader({ attribution, report }) },
        }),
    );

    const out = await new CarImportHttpRepository().download('abc');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/models/import');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ uid: 'abc' });
    expect(new Uint8Array(out.buf)).toEqual(new Uint8Array([7, 8, 9]));
    expect(out).toMatchObject({ attribution, report });
  });

  it('refuses a download that came without its credits', async () => {
    stubFetch(() => new Response(new Uint8Array([1])));
    await expect(new CarImportHttpRepository().download('abc')).rejects.toMatchObject({
      code: 'upstream',
    });
  });
});

describe('CarImportHttpRepository.autoDownload', () => {
  it('sends the car and only the last 20 models already tried, and returns the pick and the alternatives', async () => {
    const meta = {
      attribution: makeAttribution(),
      report: { triangles: 5, materials: 1, textures: 0, bytes: 3 },
      pick: { uid: 'u1', score: 80, heavy: false },
      alternatives: [],
    };
    const fetchMock = stubFetch(
      () => new Response(new Uint8Array([1, 2]), { headers: { 'x-housey-model': metaHeader(meta) } }),
    );
    const tried = Array.from({ length: 25 }, (_, i) => `u${i}`);

    const out = await new CarImportHttpRepository().autoDownload('car_x', tried);

    const sent = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/models/auto');
    expect(sent).toEqual({ carId: 'car_x', skip: tried.slice(-20) });
    expect(out).toMatchObject({ pick: meta.pick, alternatives: [] });
    expect(out.buf.byteLength).toBe(2);
  });
});

describe('CarImportHttpRepository.tokenStatus', () => {
  const status = async (reply: () => Response | Promise<Response>) => {
    stubFetch(reply);
    return new CarImportHttpRepository().tokenStatus();
  };

  it('is true only when the server says the token is configured', async () => {
    expect(await status(() => json({ tokenConfigured: true }))).toBe(true);
    expect(await status(() => json({ tokenConfigured: false }))).toBe(false);
    expect(await status(() => json({ tokenConfigured: 'yes' }))).toBe(false);
  });

  it('is false when the server fails or cannot be reached', async () => {
    expect(await status(() => new Response('no', { status: 500 }))).toBe(false);
    expect(await status(() => Promise.reject(new TypeError('offline')))).toBe(false);
  });
});
