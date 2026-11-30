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
    expect(await service.ingress()).toEqual({ path: `/api/hassio_ingress/${TOKEN}`, slug: SLUG });
    expect(supervisor.state.calls).toEqual([
      { url: 'http://supervisor.test/addons/self/info', auth: 'Bearer addon-token' },
    ]);
  });

  it('is null when the Supervisor refuses the token, and never throws when it is down', async () => {
    const supervisor = fakeSupervisor('another-token');
    vi.stubEnv('SUPERVISOR_TOKEN', 'addon-token');
    vi.stubGlobal('fetch', supervisor.fetch);
    expect(await new SupervisorService().ingress()).toBeNull();
    supervisor.state.down = true;
    expect(await new SupervisorService().ingress()).toBeNull();
  });

  it('does not call anything outside the add-on', async () => {
    const supervisor = fakeSupervisor();
    vi.stubEnv('SUPERVISOR_TOKEN', '');
    vi.stubGlobal('fetch', supervisor.fetch);
    expect(await new SupervisorService().ingress()).toBeNull();
    expect(supervisor.state.calls).toEqual([]);
  });
});
