import { describe, expect, it } from 'vitest';
import type { HaFetch } from '@/core/services/home-assistant/ha-call.utils';
import { AdvisorHomeGateway } from '@/features/advisor/data/advisor-home.gateway';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';

class TestGateway extends AdvisorHomeGateway {
  time = 5_000_000;
  protected override now(): number {
    return this.time;
  }
}

function setup(answer: (path: string, init?: RequestInit) => Response = () => Response.json({})) {
  const ha = new FakeHomeAssistantService();
  const requests: { path: string; init?: RequestInit }[] = [];
  const fetchHa: HaFetch = async (path, init) => {
    requests.push({ path, init });
    return answer(path, init);
  };
  // The real service hands out one function per home; the fake wraps a new one per call, so pin one like the real one does.
  ha.fetchOf = () => fetchHa;
  return { gateway: new TestGateway(ha), requests };
}

describe('AdvisorHomeGateway', () => {
  it('reads config and states', async () => {
    const { gateway, requests } = setup((path) => Response.json(path === 'config' ? { time_zone: 'UTC' } : [{ entity_id: 'a' }]));
    expect(await gateway.config(MAIN_HA_HOME)).toEqual({ time_zone: 'UTC' });
    expect(await gateway.states(MAIN_HA_HOME)).toEqual([{ entity_id: 'a' }]);
    expect(requests.map((r) => r.path)).toEqual(['config', 'states']);
  });

  it('asks the read only forecast service with a POST for the hourly forecast of the entity', async () => {
    const { gateway, requests } = setup();
    await gateway.forecasts(MAIN_HA_HOME, 'weather.home');
    expect(requests[0]?.path).toBe('services/weather/get_forecasts?return_response');
    expect(requests[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(requests[0]?.init?.body))).toEqual({ entity_id: 'weather.home', type: 'hourly' });
  });

  it('keeps an answer 30 minutes, per path and body', async () => {
    const { gateway, requests } = setup();
    await gateway.config(MAIN_HA_HOME);
    await gateway.config(MAIN_HA_HOME);
    await gateway.forecasts(MAIN_HA_HOME, 'weather.a');
    await gateway.forecasts(MAIN_HA_HOME, 'weather.b');
    await gateway.forecasts(MAIN_HA_HOME, 'weather.a');
    expect(requests).toHaveLength(3);
    gateway.time += 31 * 60_000;
    await gateway.config(MAIN_HA_HOME);
    expect(requests).toHaveLength(4);
  });

  it('keeps at most 16 requests per home', async () => {
    const { gateway, requests } = setup();
    for (let i = 0; i < 17; i++) await gateway.forecasts(MAIN_HA_HOME, `weather.e${i}`);
    await gateway.forecasts(MAIN_HA_HOME, 'weather.e16');
    expect(requests).toHaveLength(17);
    await gateway.forecasts(MAIN_HA_HOME, 'weather.e0');
    expect(requests).toHaveLength(18);
  });

  it('does not share answers between two fetch functions (homes)', async () => {
    const ha = new FakeHomeAssistantService();
    const asked: string[] = [];
    const functions = new Map<string, HaFetch>();
    ha.fetchOf = (home) => {
      const hit = functions.get(home.id);
      if (hit) return hit;
      const made: HaFetch = async () => {
        asked.push(home.id);
        return Response.json({});
      };
      functions.set(home.id, made);
      return made;
    };
    const gateway = new TestGateway(ha);
    await gateway.config(MAIN_HA_HOME);
    await gateway.config({ ...MAIN_HA_HOME, id: 'other' });
    await gateway.config(MAIN_HA_HOME);
    expect(asked).toEqual(['main', 'other']);
  });

  it('refuses an unsuccessful or oversized answer and does not keep it', async () => {
    let status = 500;
    const { gateway, requests } = setup(() => new Response('x', { status }));
    await expect(gateway.states(MAIN_HA_HOME)).rejects.toThrow('Source unavailable');
    status = 200;
    await expect(gateway.states(MAIN_HA_HOME)).rejects.toThrow();
    expect(requests).toHaveLength(2);
  });

  it('refuses an answer over 2 MB', async () => {
    const { gateway } = setup(() => new Response('a'.repeat(2_000_001)));
    await expect(gateway.states(MAIN_HA_HOME)).rejects.toThrow('Source response too large');
  });
});
