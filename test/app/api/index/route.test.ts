import { describe, expect, it, vi } from 'vitest';
import {
  CROSS_SITE,
  TEST_SCOPE,
  routeRequest,
  useRouteDatabase,
} from '@test/app/api/route.harness';
import { SLUG, TOKEN, fakeSupervisor } from '@test/core/services/supervisor/supervisor.fake';

/** A fresh route (and container, so a fresh Supervisor lookup) per test. */
async function route() {
  vi.resetModules();
  return import('@/app/api/index/route');
}

describe('GET /api/index', () => {
  useRouteDatabase();

  it('lists the dashboards without an ingress address when Doshy is not an add-on', async () => {
    vi.stubEnv('SUPERVISOR_TOKEN', '');
    const res = await (await route()).GET(routeRequest('/api/index', { headers: TEST_SCOPE }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ app: 'doshy' });
    expect(body).not.toHaveProperty('ingress');
    expect(body).not.toHaveProperty('addonSlug');
    expect(body.ingressError).toBe('not_addon');
  });

  it('adds the add-on ingress path and slug from the Supervisor', async () => {
    const supervisor = fakeSupervisor();
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    const res = await (await route()).GET(routeRequest('/api/index', { headers: TEST_SCOPE }));
    expect(await res.json()).toMatchObject({
      app: 'doshy',
      ingress: `/api/hassio_ingress/${TOKEN}`,
      addonSlug: SLUG,
    });
  });

  it('still answers the list, with the reason, when the Supervisor is down', async () => {
    const supervisor = fakeSupervisor();
    supervisor.state.down = true;
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    const res = await (await route()).GET(routeRequest('/api/index', { headers: TEST_SCOPE }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).not.toHaveProperty('ingress');
    expect(body.ingressError).toBe('supervisor_unreachable');
  });

  it('answers with the ingress path when ingress_url ends in two slashes (the add-on config has ingress_entry: /)', async () => {
    const supervisor = fakeSupervisor();
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    const res = await (await route()).GET(routeRequest('/api/index', { headers: TEST_SCOPE }));
    const body = await res.json();
    expect(JSON.stringify(supervisor.state.body)).toContain(`${TOKEN}//`);
    expect(body.ingress).toBe(`/api/hassio_ingress/${TOKEN}`);
    expect(body).not.toHaveProperty('ingressError');
  });

  it('refuses a cross-site read', async () => {
    const res = await (await route()).GET(routeRequest('/api/index', { headers: CROSS_SITE }));
    expect(res.status).toBe(403);
  });
});
