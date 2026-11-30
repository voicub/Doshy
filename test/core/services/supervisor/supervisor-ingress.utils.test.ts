import { describe, expect, it } from 'vitest';
import {
  INGRESS_RETRY_MS,
  createIngressLookup,
  parseSelfInfo,
  withIngress,
} from '@/core/services/supervisor/supervisor-ingress.utils';
import { SLUG, TOKEN, selfInfo } from './supervisor.fake';

describe('parseSelfInfo', () => {
  it('reads the ingress path without its trailing slash, and the slug', () => {
    expect(parseSelfInfo(selfInfo())).toEqual({ path: `/api/hassio_ingress/${TOKEN}`, slug: SLUG });
    expect(parseSelfInfo(selfInfo({ ingress_url: `/api/hassio_ingress/${TOKEN}` }))?.path).toBe(
      `/api/hassio_ingress/${TOKEN}`,
    );
  });

  it('refuses anything that is not a plain ingress path of this host', () => {
    for (const ingress_url of [
      null,
      '',
      'https://evil.example/api/hassio_ingress/abc/',
      '//evil.example/api/hassio_ingress/abc/',
      '/api/hassio_ingress/',
      '/api/hassio_ingress/a b/',
      '/api/hassio_ingress/a/b/',
      '/api/hassio_ingress/abc/../x',
      '/other/abc/',
    ])
      expect(parseSelfInfo(selfInfo({ ingress_url })), String(ingress_url)).toBeNull();
    expect(parseSelfInfo(selfInfo({ slug: 'bad slug' }))).toBeNull();
    expect(parseSelfInfo(selfInfo({ slug: 7 }))).toBeNull();
  });

  it('is null for a body that has no data', () => {
    for (const body of [null, undefined, 'x', {}, { data: null }, { data: { slug: SLUG } }])
      expect(parseSelfInfo(body)).toBeNull();
  });
});

describe('withIngress', () => {
  it('adds the two fields, and leaves the index alone without an address', () => {
    const index = { app: 'doshy' };
    expect(withIngress(index, { path: '/api/hassio_ingress/x', slug: 's' })).toEqual({
      app: 'doshy',
      ingress: '/api/hassio_ingress/x',
      addonSlug: 's',
    });
    expect(withIngress(index, null)).toBe(index);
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

  it('asks nothing outside the add-on (no token)', async () => {
    const h = harness(null);
    expect(await h.lookup()).toBeNull();
    expect(h.state.loads).toBe(0);
  });

  it('asks once for callers that arrive together, and keeps the answer', async () => {
    const h = harness();
    const [a, b] = await Promise.all([h.lookup(), h.lookup()]);
    expect(a).toEqual(b);
    expect(a?.slug).toBe(SLUG);
    await h.lookup();
    expect(h.state.loads).toBe(1);
  });

  it('answers null at once after a failure and asks again only after the pause', async () => {
    const h = harness();
    h.state.answer = () => Promise.reject(new Error('down'));
    expect(await h.lookup()).toBeNull();
    expect(await h.lookup()).toBeNull();
    expect(h.state.loads).toBe(1);
    h.advance(INGRESS_RETRY_MS - 1);
    expect(await h.lookup()).toBeNull();
    expect(h.state.loads).toBe(1);
    h.state.answer = () => Promise.resolve(selfInfo());
    h.advance(1);
    expect((await h.lookup())?.slug).toBe(SLUG);
    expect(h.state.loads).toBe(2);
  });

  it('treats an add-on without ingress like a failure', async () => {
    const h = harness();
    h.state.answer = () => Promise.resolve(selfInfo({ ingress_url: null }));
    expect(await h.lookup()).toBeNull();
    expect(await h.lookup()).toBeNull();
    expect(h.state.loads).toBe(1);
  });
});
