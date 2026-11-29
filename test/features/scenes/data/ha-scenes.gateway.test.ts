import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { STATES } from '@test/features/scenes/domain/scene.fixture';
import { HaScenesGateway } from '@/features/scenes/data/ha-scenes.gateway';
import type { Call } from '@/features/scenes/domain/scene-run.utils';

const call: Call = { domain: 'light', service: 'turn_on', entity: 'light.living_main', data: { entity_id: 'light.living_main', brightness_pct: 20 } };
let ha: FakeHomeAssistantService;
let gateway: HaScenesGateway;

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  gateway = new HaScenesGateway(ha);
});

describe('HaScenesGateway.knownStates', () => {
  it('reads the states of the home and keeps the state and attributes of each entity', async () => {
    const paths: string[] = [];
    ha.fetch = async (path) => (paths.push(path), Response.json(Object.values(STATES)));
    const known = await gateway.knownStates(MAIN_HA_HOME);
    expect(paths).toEqual(['states']);
    expect(known['light.living_main']).toEqual({ state: STATES['light.living_main'].state, attributes: STATES['light.living_main'].attributes });
    expect(Object.keys(known)).toHaveLength(Object.keys(STATES).length);
    expect(ha.callsTo('fetchOf')[0].args).toEqual([MAIN_HA_HOME]);
  });

  it('throws with the status when Home Assistant refuses', async () => {
    ha.fetch = async () => new Response('no', { status: 503 });
    await expect(gateway.knownStates(MAIN_HA_HOME)).rejects.toThrow('Home Assistant answered HTTP 503');
  });
});

describe('HaScenesGateway.send', () => {
  it('posts the checked data to the service path', async () => {
    const seen: { path: string; init?: RequestInit }[] = [];
    ha.fetch = async (path, init) => (seen.push({ path, init }), Response.json([]));
    await expect(gateway.send(MAIN_HA_HOME, call)).resolves.toEqual({ ok: true });
    expect(seen[0].path).toBe('services/light/turn_on');
    expect(seen[0].init?.method).toBe('POST');
    expect(JSON.parse(String(seen[0].init?.body))).toEqual(call.data);
  });

  it('reports a refusal as the outcome, not an exception', async () => {
    ha.fetch = async () => new Response('no', { status: 500 });
    await expect(gateway.send(MAIN_HA_HOME, call)).resolves.toEqual({ ok: false, error: 'Home Assistant refused it (HTTP 500)' });
  });

  it('reports a network failure as the outcome', async () => {
    ha.fetch = async () => {
      throw new Error('connection refused');
    };
    await expect(gateway.send(MAIN_HA_HOME, call)).resolves.toEqual({ ok: false, error: 'connection refused' });
  });
});
