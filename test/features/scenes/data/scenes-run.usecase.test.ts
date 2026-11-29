import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeHaStatesGateway } from '@test/features/devices/data/ha-states.gateway.fake';
import { STATES } from '@test/features/scenes/domain/scene.fixture';
import { HttpService } from '@/core/services/http/http.service';
import { HaScenesGateway } from '@/features/scenes/data/ha-scenes.gateway';
import { ScenesRunUseCase } from '@/features/scenes/data/scenes-run.usecase';
import { MAX_ACTIONS } from '@/features/scenes/domain/scene-run.utils';
import type { IScenesGateway } from '@/features/scenes/domain/scenes.gateway.interface';
import { FakeScenesGateway } from './ha-scenes.gateway.fake';

type Json = { ok?: boolean; results?: { ok: boolean; error?: string }[]; error?: string };

const act = (domain: string, service: string, entity_id: string, data?: Record<string, unknown>) => ({ domain, service, entity_id, ...(data ? { data } : {}) });
const post = (body: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
  new Request('http://doshy.test/api/ha/scene', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });

let ha: FakeHomeAssistantService;
let states: FakeHaStatesGateway;

function build(gateway: IScenesGateway) {
  return new ScenesRunUseCase(gateway, ha, new HttpService(), states);
}
const answer = async (res: Response) => ({ status: res.status, body: (await res.json()) as Json });

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  states = new FakeHaStatesGateway();
});

describe('on a fake gateway', () => {
  let gateway: FakeScenesGateway;
  let useCase: ScenesRunUseCase;
  beforeEach(() => {
    gateway = new FakeScenesGateway();
    useCase = build(gateway);
  });

  it('runs every call, reports each one and forgets the cached states', async () => {
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_on', 'light.living_main', { brightness_pct: 20 }), act('cover', 'close_cover', 'cover.living_blind')] })));
    expect(r).toEqual({ status: 200, body: { ok: true, results: [{ ok: true }, { ok: true }] } });
    expect(gateway.callsTo('send').map((c) => (c.args[1] as { entity: string }).entity)).toEqual(['light.living_main', 'cover.living_blind']);
    expect(states.callsTo('forget')).toHaveLength(1);
  });

  it('one failing call is reported where it happened and the rest still go out', async () => {
    gateway.refused = { 'light.kitchen_ceiling': 'Home Assistant refused it (HTTP 500)' };
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_off', 'light.kitchen_ceiling'), act('light', 'turn_off', 'light.bedroom_ceiling')] })));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: false, results: [{ ok: false, error: 'Home Assistant refused it (HTTP 500)' }, { ok: true }] });
    expect(gateway.callsTo('send')).toHaveLength(2);
  });

  it('reports an entity Home Assistant does not know and does not call it', async () => {
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_off', 'light.gone_missing')] })));
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(false);
    expect(r.body.results?.[0].error).toMatch(/not known/);
    expect(gateway.callsTo('send')).toHaveLength(0);
  });

  it('asks the gateway about the home of the request', async () => {
    ha.home = { ...ha.home, id: 'abc123def4' };
    await useCase.run(post({ actions: [act('light', 'turn_off', 'light.bedroom_ceiling')] }));
    expect(gateway.callsTo('knownStates')[0].args).toEqual(['abc123def4']);
    expect(gateway.callsTo('send')[0].args[0]).toBe('abc123def4');
  });

  it('answers a plain 502 when Home Assistant cannot be asked, and sends nothing', async () => {
    gateway.failNext('knownStates', new Error('connection refused'));
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_off', 'light.bedroom_ceiling')] })));
    expect(r).toEqual({ status: 502, body: { error: 'Home Assistant could not be asked: connection refused' } });
    expect(gateway.callsTo('send')).toHaveLength(0);
  });

  it('lets an unknown home propagate, before any read', async () => {
    ha.resolveError = new Error('unknown home');
    await expect(useCase.run(post({ actions: [act('light', 'turn_off', 'light.bedroom_ceiling')] }))).rejects.toThrow('unknown home');
    expect(gateway.callsTo('knownStates')).toHaveLength(0);
    expect(states.callsTo('forget')).toHaveLength(0);
  });

  it('refuses a request from another site with 403 and does nothing', async () => {
    const res = await useCase.run(post({ actions: [] }, { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' }));
    expect(res.status).toBe(403);
    expect(gateway.calls).toHaveLength(0);
  });

  it('refuses anything but JSON with 415', async () => {
    const r = await answer(await useCase.run(post('{}', { 'content-type': 'text/plain' })));
    expect(r).toEqual({ status: 415, body: { error: 'Send JSON.' } });
  });

  it('refuses a body over 64 KiB with 413', async () => {
    const r = await answer(await useCase.run(post(JSON.stringify({ pad: 'x'.repeat(64 * 1024) }))));
    expect(r).toEqual({ status: 413, body: { error: 'That request is too large.' } });
    expect(gateway.calls).toHaveLength(0);
  });

  it('treats a body that is not JSON as a bad batch (400)', async () => {
    const r = await answer(await useCase.run(post('{nope')));
    expect(r).toEqual({ status: 400, body: { error: 'Send a list of actions.' } });
    expect(states.callsTo('forget')).toHaveLength(1);
  });

  it('allows 30 runs a minute and refuses the next with 429', async () => {
    const body = { actions: [act('light', 'turn_off', 'light.bedroom_ceiling')] };
    for (let i = 0; i < 30; i++) expect((await useCase.run(post(body))).status).toBe(200);
    const r = await answer(await useCase.run(post(body)));
    expect(r).toEqual({ status: 429, body: { error: 'Too many scenes at once. Try again in a moment.' } });
  });
});

describe('on the Home Assistant gateway (fake Home Assistant)', () => {
  const sent: { path: string; body: unknown }[] = [];
  let useCase: ScenesRunUseCase;
  /** `failing` names entities whose service call Home Assistant refuses. */
  function serve(failing: string[] = []) {
    sent.length = 0;
    ha.fetch = async (path, init) => {
      if (path === 'states') return Response.json(Object.values(STATES));
      const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
      sent.push({ path, body });
      const target = body && typeof body === 'object' && 'entity_id' in body ? String(body.entity_id) : '';
      return failing.includes(target) ? new Response('no', { status: 500 }) : Response.json([]);
    };
  }
  beforeEach(() => {
    serve();
    useCase = build(new HaScenesGateway(ha));
  });

  it('runs a scene through the service paths with the checked data', async () => {
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_on', 'light.living_main', { brightness_pct: 20 }), act('cover', 'close_cover', 'cover.living_blind'), act('climate', 'set_temperature', 'climate.living', { temperature: 19 })] })));
    expect(r).toEqual({ status: 200, body: { ok: true, results: [{ ok: true }, { ok: true }, { ok: true }] } });
    expect(sent.map((s) => s.path).sort()).toEqual(['services/climate/set_temperature', 'services/cover/close_cover', 'services/light/turn_on']);
    expect(sent.find((s) => s.path === 'services/light/turn_on')?.body).toEqual({ brightness_pct: 20, entity_id: 'light.living_main' });
  });

  it('a refused device and an unknown one are reported, the rest still run', async () => {
    serve(['light.kitchen_ceiling']);
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_off', 'light.kitchen_ceiling'), act('light', 'turn_off', 'light.bedroom_ceiling'), act('light', 'turn_off', 'light.gone_missing')] })));
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(false);
    expect(r.body.results?.map((x) => x.ok)).toEqual([false, true, false]);
    expect(r.body.results?.[0].error).toMatch(/refused/);
    expect(r.body.results?.[2].error).toMatch(/not known/);
    expect(sent).toHaveLength(2);
  });

  it('a bad action refuses the whole batch with 400 and nothing is sent', async () => {
    const bad: unknown[] = [
      { actions: [act('light', 'turn_off', 'light.bedroom_ceiling'), act('homeassistant', 'restart', 'light.a')] },
      { actions: [act('lock', 'unlock', 'lock.front_door')] },
      { actions: [act('script', 'turn_on', 'script.bye', { variables: { x: 1 } })] },
      { actions: [act('light', 'turn_on', 'light.bedroom_ceiling', { brightness_pct: 500 })] },
      { actions: [act('climate', 'set_temperature', 'climate.living', { temperature: 31 })] }, // the thermostat's own limit is 30
      { actions: [act('cover', 'open_cover', 'cover.garage_door')] },
      { actions: [act('light', 'turn_off', 'switch.server')] },
      { actions: [] },
      { actions: 'nope' },
      null,
      { actions: Array.from({ length: MAX_ACTIONS + 1 }, () => act('light', 'turn_off', 'light.bedroom_ceiling')) },
    ];
    for (const body of bad) {
      const r = await useCase.run(post(body ?? 'null'));
      expect(r.status, JSON.stringify(body)?.slice(0, 80)).toBe(400);
    }
    expect(sent).toHaveLength(0);
  });

  it('scene.turn_on and script.turn_on are allowed in a batch, only without arguments', async () => {
    expect((await useCase.run(post({ actions: [act('scene', 'turn_on', 'scene.evening')] }))).status).toBe(200);
    expect(sent[0]).toEqual({ path: 'services/scene/turn_on', body: { entity_id: 'scene.evening' } });
    expect((await useCase.run(post({ actions: [act('script', 'turn_on', 'script.x', { a: 1 })] }))).status).toBe(400);
    expect((await useCase.run(post({ actions: [act('scene', 'turn_on', 'light.x')] }))).status).toBe(400);
  });

  it('a missing scene or script is reported, not run', async () => {
    const r = await answer(await useCase.run(post({ actions: [act('script', 'turn_on', 'script.does_not_exist')] })));
    expect(r.status).toBe(200);
    expect(r.body.results?.[0].ok).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('Home Assistant being down is a plain 502', async () => {
    ha.fetch = async () => {
      throw new Error('connection refused');
    };
    const r = await answer(await useCase.run(post({ actions: [act('light', 'turn_off', 'light.bedroom_ceiling')] })));
    expect(r.status).toBe(502);
    expect(r.body.error).toMatch(/could not be asked/);
  });
});
