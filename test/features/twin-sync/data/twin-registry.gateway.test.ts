import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { TwinRegistryGateway } from '@/features/twin-sync/data/twin-registry.gateway';

const TEMPLATE_ANSWER = {
  floors: [{ id: 'g', name: 'Ground' }],
  areas: [{ id: 'kitchen', name: 'Kitchen', floor: 'g', entities: ['light.lamp'] }],
};

describe('TwinRegistryGateway', () => {
  let ha: FakeHomeAssistantService;
  let gateway: TwinRegistryGateway;
  let asked: number;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', class {
      constructor() {
        throw new Error('Could not reach Home Assistant'); // the registries cannot be read: the template API is used
      }
    });
    vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    asked = 0;
    ha = new FakeHomeAssistantService();
    ha.fetch = async () => (asked++, Response.json(TEMPLATE_ANSWER));
    gateway = new TwinRegistryGateway(ha);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('reads once for browsers asking together and keeps the answer for a minute', async () => {
    await Promise.all([gateway.read(MAIN_HA_HOME), gateway.read(MAIN_HA_HOME)]);
    vi.advanceTimersByTime(59_000);
    await gateway.read(MAIN_HA_HOME);
    expect(asked).toBe(1);
    vi.advanceTimersByTime(2000);
    await gateway.read(MAIN_HA_HOME);
    expect(asked).toBe(2);
  });

  it('serves the last registry, without a marker, while Home Assistant fails, and logs one line for the burst', async () => {
    const first = await gateway.read(MAIN_HA_HOME);
    vi.advanceTimersByTime(61_000);
    ha.fetch = async () => new Response('', { status: 500 });
    const burst = await Promise.all([1, 2, 3, 4, 5].map(() => gateway.read(MAIN_HA_HOME)));
    for (const r of burst) expect(r).toEqual(first);
    expect(vi.mocked(console.error)).toHaveBeenCalledTimes(1);
  });

  it('rejects when there is no last registry', async () => {
    ha.fetch = async () => new Response('', { status: 500 });
    await expect(gateway.read(MAIN_HA_HOME)).rejects.toThrow('Home Assistant could not list its areas');
  });
});
