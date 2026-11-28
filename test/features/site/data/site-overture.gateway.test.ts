import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SiteOvertureGateway } from '@/features/site/data/site-overture.gateway';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import {
  ARCHIVE_URL,
  RELEASE,
  STAC_ROOT_URL,
  THEME_URL,
  emptyArchive,
  fakeOverture,
} from '@test/features/site/domain/site-overture-upstream.fixture';

const stubFetch = (fetchFn: (input: string | URL | Request, init?: RequestInit) => Promise<Response>) =>
  vi.stubGlobal('fetch', vi.fn(fetchFn));

let gateway: SiteOvertureGateway;
beforeEach(() => {
  gateway = new SiteOvertureGateway();
});
afterEach(() => vi.useRealTimers());

describe('discoverRelease', () => {
  it('asks the STAC root for the release and the release catalogue for its archive, only on Overture hosts', async () => {
    const net = fakeOverture(emptyArchive());
    stubFetch(net.fetchFn);

    expect(await gateway.discoverRelease()).toEqual({ release: RELEASE, url: ARCHIVE_URL });

    expect(net.urls).toEqual([STAC_ROOT_URL, THEME_URL]);
  });

  it('refuses a root that does not name a release, without asking for a catalogue', async () => {
    const net = fakeOverture(emptyArchive(), { stac: { root: { latest: '../../etc' } } });
    stubFetch(net.fetchFn);

    await expect(gateway.discoverRelease()).rejects.toMatchObject({ status: 502 });
    expect(net.urls).toEqual([STAC_ROOT_URL]);
  });

  it('refuses a catalogue that links an archive on another host', async () => {
    const theme = { links: [{ rel: 'pmtiles', href: 'https://evil.example/x.pmtiles' }] };
    stubFetch(fakeOverture(emptyArchive(), { stac: { theme } }).fetchFn);

    await expect(gateway.discoverRelease()).rejects.toThrow(/link/);
  });

  it('refuses a catalogue without links', async () => {
    stubFetch(fakeOverture(emptyArchive(), { stac: { theme: {} } }).fetchFn);

    await expect(gateway.discoverRelease()).rejects.toBeInstanceOf(OvertureError);
  });

  it('refuses a catalogue that answers with an error or something too large', async () => {
    stubFetch(async () => new Response('down', { status: 503 }));
    await expect(gateway.discoverRelease()).rejects.toThrow('Overture Maps did not answer.');

    stubFetch(async () => new Response(new Uint8Array(300 * 1024)));
    await expect(gateway.discoverRelease()).rejects.toThrow('Overture Maps answered with something too large.');
  });

  it('never follows a redirect and sends a timeout signal and the user agent', async () => {
    const net = fakeOverture(emptyArchive());
    const spy = vi.fn(net.fetchFn);
    vi.stubGlobal('fetch', spy);

    await gateway.discoverRelease();

    const init = spy.mock.calls[0][1];
    expect(init?.redirect).toBe('error');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init?.headers).get('user-agent')).toMatch(/^doshy\//);
  });
});

describe('readRange', () => {
  const answer = (status: number, length: number) => async (_input: string | URL | Request, _init?: RequestInit) =>
    new Response(new Uint8Array(length), { status });

  it('accepts a real 206 of exactly the size asked for and asks for that byte range', async () => {
    const spy = vi.fn(answer(206, 100));
    vi.stubGlobal('fetch', spy);

    expect((await gateway.readRange(ARCHIVE_URL, 10, 100)).length).toBe(100);

    expect(new Headers(spy.mock.calls[0][1]?.headers).get('range')).toBe('bytes=10-109');
  });

  it('refuses a server that ignores Range and sends the whole file', async () => {
    stubFetch(answer(200, 100));
    await expect(gateway.readRange(ARCHIVE_URL, 0, 100)).rejects.toBeInstanceOf(OvertureError);
  });

  it.each([60, 140])('refuses an answer of %i bytes when 100 were asked for', async (length) => {
    stubFetch(answer(206, length));
    await expect(gateway.readRange(ARCHIVE_URL, 0, 100)).rejects.toThrow(
      'Overture Maps answered with the wrong amount of data.',
    );
  });

  it.each([
    [-1, 10],
    [0, 0],
    [0, 1e9],
    [1.5, 10],
  ])('does not even send the absurd range %d+%d', async (offset, length) => {
    const spy = vi.fn(answer(206, 100));
    vi.stubGlobal('fetch', spy);

    await expect(gateway.readRange(ARCHIVE_URL, offset, length)).rejects.toThrow('Overture Maps data is damaged.');

    expect(spy).not.toHaveBeenCalled();
  });
});

describe('the upstream limit', () => {
  it('lets 120 requests a minute reach Overture, then answers 429, then recovers with the next minute', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000_000_000);
    stubFetch(async () => new Response(new Uint8Array(10), { status: 206 }));
    for (let i = 0; i < 120; i++) await gateway.readRange(ARCHIVE_URL, 0, 10);

    await expect(gateway.readRange(ARCHIVE_URL, 0, 10)).rejects.toMatchObject({
      status: 429,
      message: 'Overture Maps is being asked too often. Try again in a minute.',
    });
    await expect(gateway.discoverRelease()).rejects.toMatchObject({ status: 429 });

    vi.advanceTimersByTime(60_000);
    expect((await gateway.readRange(ARCHIVE_URL, 0, 10)).length).toBe(10);
  });
});
