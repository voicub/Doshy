import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSiteData } from '@test/features/site/domain/site-data.fixture';
import { SiteDataHttpRepository } from '@/features/site/data/site-data.http.repository';

describe('SiteDataHttpRepository', () => {
  const fetchMock = vi.fn();
  const signal = new AbortController().signal;
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the data route for the point and radius and returns the data', async () => {
    const data = makeSiteData();
    fetchMock.mockResolvedValue(Response.json(data));
    const out = await new SiteDataHttpRepository().load(48.1, 11.5, 250, false, signal);
    expect(out).toEqual(data);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/site/data?lat=48.1&lon=11.5&radius=250');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('skips the server cache when asked to', async () => {
    fetchMock.mockResolvedValue(Response.json(makeSiteData()));
    await new SiteDataHttpRepository().load(48.1, 11.5, 250, true, signal);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/site/data?lat=48.1&lon=11.5&radius=250&fresh=1');
  });

  it("fails with the server's sentence when it answers an error body", async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'OpenStreetMap is busy.' }, { status: 502 }));
    await expect(new SiteDataHttpRepository().load(1, 2, 250, false, signal)).rejects.toThrow('OpenStreetMap is busy.');
  });

  it('fails with a plain sentence when the error has no readable body', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 500 }));
    await expect(new SiteDataHttpRepository().load(1, 2, 250, false, signal)).rejects.toThrow('The surroundings could not be loaded.');
  });

  it('refuses an answer that is not site data', async () => {
    fetchMock.mockResolvedValue(Response.json({ version: 2 }));
    await expect(new SiteDataHttpRepository().load(1, 2, 250, false, signal)).rejects.toThrow(
      'The surroundings came back in a form this version does not understand.',
    );
  });

  it("passes the caller's abort on to the request, and lets a network failure through as it is", async () => {
    const ctrl = new AbortController();
    fetchMock.mockImplementation((_url: string, init: RequestInit) =>
      init.signal?.aborted ? Promise.reject(init.signal.reason) : Promise.reject(new TypeError('Failed to fetch')),
    );
    await expect(new SiteDataHttpRepository().load(1, 2, 250, false, ctrl.signal)).rejects.toBeInstanceOf(TypeError);
    ctrl.abort();
    await expect(new SiteDataHttpRepository().load(1, 2, 250, false, ctrl.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
