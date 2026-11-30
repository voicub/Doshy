import { describe, expect, it } from 'vitest';
import {
  INGRESS_RETRY_MS,
  SupervisorLookupError,
  createIngressLookup,
  readSelfInfo,
  withIngress,
} from '@/core/services/supervisor/supervisor-ingress.utils';
import type { IngressLookup } from '@/core/services/supervisor/supervisor.service.interface';
import { SLUG, TOKEN, selfInfo } from './supervisor.fake';

const PATH = `/api/hassio_ingress/${TOKEN}`;
const found = { ingress: { path: PATH, slug: SLUG }, error: null };

describe('readSelfInfo', () => {
  it('reads the address from what the real Supervisor answers for `ingress_entry: /` (ingress_url ends in two slashes)', () => {
    expect(readSelfInfo(selfInfo())).toEqual(found);
  });

  it('reads every shape the Supervisor produces: entry only, url only, url with one slash, url with an entry path', () => {
    for (const data of [
      { ingress_url: undefined },
      { ingress_entry: undefined, ingress_url: `${PATH}/` },
      { ingress_entry: undefined, ingress_url: `${PATH}//` },
      { ingress_entry: undefined, ingress_url: `${PATH}//index.html` },
      { ingress_entry: null, ingress_url: `${PATH}` },
      { ingress_entry: `${PATH}/` },
    ])
      expect(readSelfInfo(selfInfo(data)), JSON.stringify(data)).toEqual(found);
  });

  it('keeps a dot in the slug (the Supervisor allows it) and refuses other characters', () => {
    expect(readSelfInfo(selfInfo({ slug: 'a0b1c2d3_doshy.beta' })).ingress?.slug).toBe(
      'a0b1c2d3_doshy.beta',
    );
    for (const slug of ['bad slug', 'a/b', '', 7, null])
      expect(readSelfInfo(selfInfo({ slug })), String(slug)).toEqual({
        ingress: null,
        error: 'supervisor_bad_body',
      });
  });

  it('says no_ingress for an add-on without an address, bad_ingress_url for one that is not a plain ingress path of this host', () => {
    for (const data of [
      { ingress_entry: null, ingress_url: null },
      { ingress_entry: '', ingress_url: '' },
      { ingress_entry: undefined, ingress_url: undefined },
    ])
      expect(readSelfInfo(selfInfo(data)), JSON.stringify(data)).toEqual({
        ingress: null,
        error: 'no_ingress',
      });
    for (const ingress_url of [
      'https://evil.example/api/hassio_ingress/abc/',
      '//evil.example/api/hassio_ingress/abc/',
      '/api/hassio_ingress/',
      '/api/hassio_ingress//',
      '/api/hassio_ingress/a b/',
      '/other/abc/',
      '/api/hassio_ingress/abc?x=1',
    ])
      expect(
        readSelfInfo(selfInfo({ ingress_entry: undefined, ingress_url })),
        ingress_url,
      ).toEqual({ ingress: null, error: 'bad_ingress_url' });
  });

  it('is supervisor_bad_body for a body that has no data', () => {
    for (const body of [
      null,
      undefined,
      'x',
      {},
      { data: null },
      { data: { slug: SLUG } },
      { data: 3 },
    ])
      expect(readSelfInfo(body), JSON.stringify(body)).toMatchObject({
        ingress: null,
        error: expect.stringMatching(/^supervisor_bad_body$|^no_ingress$/),
      });
    expect(readSelfInfo(null).error).toBe('supervisor_bad_body');
    expect(readSelfInfo({ data: { slug: SLUG } }).error).toBe('no_ingress');
  });
});

describe('withIngress', () => {
  it('adds the two fields, and ingressError when there is no address', () => {
    const index = { app: 'doshy' };
    expect(
      withIngress(index, { ingress: { path: '/api/hassio_ingress/x', slug: 's' }, error: null }),
    ).toEqual({
      app: 'doshy',
      ingress: '/api/hassio_ingress/x',
      addonSlug: 's',
    });
    expect(withIngress(index, { ingress: null, error: 'supervisor_timeout' })).toEqual({
      app: 'doshy',
      ingressError: 'supervisor_timeout',
    });
  });
});

describe('createIngressLookup', () => {
  const harness = (token: string | null = 't') => {
    let clock = 1000;
    const state = { loads: 0, answer: (): Promise<unknown> => Promise.resolve(selfInfo()) };
    const lookup = createIngressLookup({
      token: token ?? undefined,
      load: () => {
        state.loads++;
        return state.answer();
      },
      now: () => clock,
    });
    return { lookup, state, advance: (ms: number) => (clock += ms) };
  };

  it('asks nothing outside the add-on (no token) and says so', async () => {
    const h = harness(null);
    expect(await h.lookup()).toEqual({ ingress: null, error: 'not_addon' });
    expect(h.state.loads).toBe(0);
  });

  it('asks once for callers that arrive together, and keeps the answer', async () => {
    const h = harness();
    const [a, b] = await Promise.all([h.lookup(), h.lookup()]);
    expect(a).toEqual(b);
    expect(a.ingress?.slug).toBe(SLUG);
    await h.lookup();
    expect(h.state.loads).toBe(1);
  });

  it('answers the reason at once after a failure and asks again only after the pause', async () => {
    const h = harness();
    h.state.answer = () => Promise.reject(new SupervisorLookupError('supervisor_timeout'));
    expect(await h.lookup()).toEqual({ ingress: null, error: 'supervisor_timeout' });
    expect(await h.lookup()).toEqual({ ingress: null, error: 'supervisor_timeout' });
    expect(h.state.loads).toBe(1);
    h.advance(INGRESS_RETRY_MS - 1);
    expect((await h.lookup()).error).toBe('supervisor_timeout');
    expect(h.state.loads).toBe(1);
    h.state.answer = () => Promise.resolve(selfInfo());
    h.advance(1);
    expect((await h.lookup()).ingress?.slug).toBe(SLUG);
    expect(h.state.loads).toBe(2);
  });

  it('calls an error nobody named supervisor_unreachable', async () => {
    const h = harness();
    h.state.answer = () => Promise.reject(new Error('down'));
    expect(await h.lookup()).toEqual({ ingress: null, error: 'supervisor_unreachable' });
  });

  it('treats an add-on without ingress like a failure, with its own reason', async () => {
    const h = harness();
    h.state.answer = () => Promise.resolve(selfInfo({ ingress_entry: null, ingress_url: null }));
    const expected: IngressLookup = { ingress: null, error: 'no_ingress' };
    expect(await h.lookup()).toEqual(expected);
    expect(await h.lookup()).toEqual(expected);
    expect(h.state.loads).toBe(1);
  });
});
