import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdvisorExternalFetch } from '@/features/advisor/data/advisor-external-fetch.service';

class TestFetch extends AdvisorExternalFetch {
  time = 1_000_000;
  on = true;
  override enabled(): boolean {
    return this.on;
  }
  protected override now(): number {
    return this.time;
  }
}

const URL_A = new URL('https://api.awattar.at/v1/marketdata');
const URL_B = new URL('https://api.open-meteo.com/v1/forecast?x=1');
const answers = (...bodies: (Response | Error)[]) => {
  const stub = vi.fn(async () => {
    const next = bodies.shift();
    if (next instanceof Error) throw next;
    return next ?? new Response('{}');
  });
  vi.stubGlobal('fetch', stub);
  return stub;
};
afterEach(() => vi.unstubAllGlobals());

describe('AdvisorExternalFetch', () => {
  it('reads the text with no redirects, no HTTP cache and a timeout', async () => {
    const stub = answers(new Response('hello'));
    expect(await new TestFetch().text(URL_A)).toBe('hello');
    const [url, init] = stub.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.href).toBe(URL_A.href);
    expect(init).toMatchObject({ cache: 'no-store', redirect: 'error' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('keeps an answer 30 minutes per URL and asks again after that', async () => {
    const stub = answers(new Response('one'), new Response('two'), new Response('other'), new Response('three'));
    const fetcher = new TestFetch();
    expect(await fetcher.text(URL_A)).toBe('one');
    expect(await fetcher.text(URL_A)).toBe('one');
    expect(await fetcher.text(URL_B)).toBe('two');
    expect(stub).toHaveBeenCalledTimes(2);
    fetcher.time += 29 * 60_000;
    expect(await fetcher.text(URL_A)).toBe('one');
    fetcher.time += 2 * 60_000;
    expect(await fetcher.text(URL_A)).toBe('other');
    expect(stub).toHaveBeenCalledTimes(3);
  });

  it('does not keep a failed read', async () => {
    const stub = answers(new Error('offline'), new Response('ok'));
    const fetcher = new TestFetch();
    await expect(fetcher.text(URL_A)).rejects.toThrow('offline');
    expect(await fetcher.text(URL_A)).toBe('ok');
    expect(stub).toHaveBeenCalledTimes(2);
  });

  it('refuses an unsuccessful answer and one without a body', async () => {
    answers(new Response('no', { status: 500 }), new Response(null, { status: 204 }));
    const fetcher = new TestFetch();
    await expect(fetcher.text(URL_A)).rejects.toThrow('Source unavailable');
    await expect(fetcher.text(URL_B)).rejects.toThrow('Source unavailable');
  });

  it('refuses an answer over 2 MB but accepts one of exactly 2 MB', async () => {
    answers(new Response('a'.repeat(2_000_001)), new Response('a'.repeat(2_000_000)));
    const fetcher = new TestFetch();
    await expect(fetcher.text(URL_A)).rejects.toThrow('Source response too large');
    expect((await fetcher.text(URL_B)).length).toBe(2_000_000);
  });

  it('reads nothing when external data is switched off, even for a cached URL', async () => {
    const stub = answers(new Response('cached'));
    const fetcher = new TestFetch();
    await fetcher.text(URL_A);
    fetcher.on = false;
    await expect(fetcher.text(URL_A)).rejects.toThrow('External data disabled');
    await expect(fetcher.text(URL_B)).rejects.toThrow('External data disabled');
    expect(stub).toHaveBeenCalledTimes(1);
  });

  it('follows DOSHY_EXTERNAL_DATA by default', () => {
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '0');
    expect(new AdvisorExternalFetch().enabled()).toBe(false);
    vi.stubEnv('DOSHY_EXTERNAL_DATA', '');
    expect(new AdvisorExternalFetch().enabled()).toBe(true);
    vi.unstubAllEnvs();
  });
});
