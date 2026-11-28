import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeOvertureAnswer, makeTerrainAnswer } from '@test/features/site/domain/site-external.fixture';
import { SiteExternalHttpRepository } from '@/features/site/data/site-external.http.repository';

describe('SiteExternalHttpRepository', () => {
  const fetchMock = vi.fn();
  const signal = new AbortController().signal;
  const repo = () => new SiteExternalHttpRepository();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the terrain route for the grid and returns the answer', async () => {
    fetchMock.mockResolvedValue(Response.json(makeTerrainAnswer()));
    const out = await repo().terrain(48.1, 11.5, 300, 65, signal);
    expect(out).toEqual({ state: 'ok', value: makeTerrainAnswer() });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/site/terrain?lat=48.1&lon=11.5&radius=300&n=65');
  });

  it('asks the Overture route and returns the buildings', async () => {
    fetchMock.mockResolvedValue(Response.json(makeOvertureAnswer()));
    const out = await repo().overture(48.1, 11.5, 300, signal);
    expect(out).toEqual({ state: 'ok', value: makeOvertureAnswer() });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/site/overture?lat=48.1&lon=11.5&radius=300');
  });

  it("answers failed with the server's sentence, and flags a 403 as downloads switched off", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'Downloads are off.' }, { status: 403 }));
    expect(await repo().terrain(1, 2, 100, 33, signal)).toEqual({ state: 'failed', disabled: true, message: 'Downloads are off.' });
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'Too many requests.' }, { status: 429 }));
    expect(await repo().overture(1, 2, 100, signal)).toEqual({ state: 'failed', disabled: false, message: 'Too many requests.' });
  });

  it('answers failed when the body is not the expected shape, and never rejects on a network failure', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ terrain: { n: 4 } }));
    expect(await repo().terrain(1, 2, 100, 33, signal)).toEqual({ state: 'failed', disabled: false, message: undefined });
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await repo().overture(1, 2, 100, signal)).toEqual({ state: 'failed', disabled: false });
  });
});
