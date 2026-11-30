export const TOKEN = 'abcdef0123456789abcdef0123456789';
export const SLUG = 'a0b1c2d3_doshy';

/**
 * The body of the Supervisor's `GET /addons/self/info` for a Doshy add-on (only the fields Doshy reads), shaped like the real one (supervisor/apps/app.py):
 * `ingress_entry` is `/api/hassio_ingress/<token>` and `ingress_url` is `/api/hassio_ingress/<token>/` followed by the add-on's own `ingress_entry`
 * setting. Doshy's config has `ingress_entry: /`, so the real `ingress_url` ends in `//`.
 */
export function selfInfo(overrides: Record<string, unknown> = {}): unknown {
  return {
    result: 'ok',
    data: {
      name: 'Doshy',
      slug: SLUG,
      ingress_entry: `/api/hassio_ingress/${TOKEN}`,
      ingress_url: `/api/hassio_ingress/${TOKEN}//`,
      ...overrides,
    },
  };
}

/**
 * A stand-in for the Supervisor's HTTP API: answers `/addons/self/info` for the one add-on token it knows (401 for another) and records the requests.
 * `down` makes it refuse connections, `body` is what the next calls return.
 */
export function fakeSupervisor(knownToken = 'addon-token') {
  const state = {
    body: selfInfo() as unknown,
    down: false,
    calls: [] as { url: string; auth: string | null }[],
  };
  const fetch = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const auth = new Headers(init?.headers).get('authorization');
    state.calls.push({ url: String(url), auth });
    if (state.down) throw new TypeError('fetch failed');
    if (auth !== `Bearer ${knownToken}`) return new Response('unauthorized', { status: 401 });
    return Response.json(state.body);
  };
  return { fetch, state };
}
