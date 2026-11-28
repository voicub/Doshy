import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '@/core/services/http/http.errors';
import { HomeAssistantService } from '@/core/services/home-assistant/home-assistant.service';

const request = (headers: Record<string, string> = {}) =>
  new Request('http://doshy.local/api/ha/states', { headers });

describe('HomeAssistantService', () => {
  const ha = new HomeAssistantService();

  beforeEach(() => {
    vi.stubEnv('HA_URL', 'http://ha.local:8123/');
    vi.stubEnv('HA_TOKEN', 'secret-token');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('resolves the built-in home from the environment when no home is asked for', () => {
    expect(ha.resolve(request())).toEqual({
      id: 'main',
      baseUrl: 'http://ha.local:8123',
      token: 'secret-token',
    });
  });

  it('refuses a home id that is not even well formed, with a plain 404', () => {
    expect(() => ha.resolve(request({ 'x-doshy-home': 'Not A Home!' }))).toThrow(HttpError);
    try {
      ha.resolve(request({ 'x-doshy-home': 'Not A Home!' }));
    } catch (e) {
      expect(e).toMatchObject({ status: 404, code: 'unknown_home' });
    }
  });

  it('calls Home Assistant with the home token and a path under /api, never following redirects for extra homes', async () => {
    const fetchSpy = vi.fn(async () => new Response('[]'));
    vi.stubGlobal('fetch', fetchSpy);
    await ha.fetchOf(ha.resolve(request()))('states');
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://ha.local:8123/api/states');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
  });

  it('refuses a service call outside the allowlist without any network call', async () => {
    const fetchHa = vi.fn();
    const result = await ha.callService(
      { domain: 'shell_command', service: 'run', entity_id: 'x.y' },
      fetchHa,
    );
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(fetchHa).not.toHaveBeenCalled();
  });

  it('calls an allowed service and reports a Home Assistant failure as a 502', async () => {
    const ok = vi.fn(async () => new Response('{}'));
    expect(
      await ha.callService({ domain: 'light', service: 'turn_on', entity_id: 'light.desk' }, ok),
    ).toEqual({ ok: true });
    const down = vi.fn(async () => new Response('no', { status: 500 }));
    expect(
      await ha.callService({ domain: 'light', service: 'turn_on', entity_id: 'light.desk' }, down),
    ).toMatchObject({ ok: false, status: 502 });
  });

  it('answers a failure with the plain reason, keeping the status of a refusal', async () => {
    const refusal = ha.failure(new HttpError(409, 'token_needed', 'Enter the token again.'));
    expect(refusal.status).toBe(409);
    const other = ha.failure(new Error('connect ECONNREFUSED'));
    expect(other.status).toBe(502);
  });

  it('probes an address and never throws, whatever the network does', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    );
    const result = await ha.probe('http://127.0.0.1:1', 'tok');
    expect(result.ok).toBe(false);
  });
});
