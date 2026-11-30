import { describe, expect, it, vi } from 'vitest';
import { SupervisorService } from '@/core/services/supervisor/supervisor.service';
import { SLUG, TOKEN, fakeSupervisor } from './supervisor.fake';

describe('SupervisorService', () => {
  it('asks the Supervisor with the add-on token and returns the ingress path', async () => {
    const supervisor = fakeSupervisor();
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubEnv('DOSHY_SUPERVISOR_URL', 'http://supervisor.test');
    vi.stubGlobal('fetch', supervisor.fetch);
    const service = new SupervisorService();
    expect(await service.ingress()).toEqual({
      ingress: { path: `/api/hassio_ingress/${TOKEN}`, slug: SLUG },
      error: null,
    });
    expect(supervisor.state.calls).toEqual([
      { url: 'http://supervisor.test/addons/self/info', auth: 'Bearer addon-token' },
    ]);
  });

  it('also takes the token from HASSIO_TOKEN (what the first add-ons got)', async () => {
    const supervisor = fakeSupervisor('old-token');
    vi.stubEnv('SUPERVISOR_TOKEN', '');
    vi.stubEnv('HASSIO_TOKEN', 'old-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    expect((await new SupervisorService().ingress()).ingress?.slug).toBe(SLUG);
  });

  it('says why when the Supervisor refuses the token, is down, is too slow or answers rubbish', async () => {
    const supervisor = fakeSupervisor('another-token');
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    expect(await new SupervisorService().ingress()).toEqual({
      ingress: null,
      error: 'supervisor_http_401',
    });
    supervisor.state.down = true;
    expect((await new SupervisorService().ingress()).error).toBe('supervisor_unreachable');
    vi.stubGlobal('fetch', () =>
      Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')),
    );
    expect((await new SupervisorService().ingress()).error).toBe('supervisor_timeout');
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('not json', { status: 200 })));
    expect((await new SupervisorService().ingress()).error).toBe('supervisor_bad_body');
  });

  it('does not call anything outside the add-on', async () => {
    const supervisor = fakeSupervisor();
    vi.stubEnv('SUPERVISOR_TOKEN', '');
    vi.stubEnv('HASSIO_TOKEN', '');
    vi.stubGlobal('fetch', supervisor.fetch);
    expect(await new SupervisorService().ingress()).toEqual({ ingress: null, error: 'not_addon' });
    expect(supervisor.state.calls).toEqual([]);
  });
});
