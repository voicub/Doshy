import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeHaStatesGateway } from './ha-states.gateway.fake';
import { HaStatesUseCase } from '@/features/devices/data/ha-states.usecase';

const req = new Request('http://doshy.test/api/ha/states');
let ha: FakeHomeAssistantService;
let gateway: FakeHaStatesGateway;
let useCase: HaStatesUseCase;

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  gateway = new FakeHaStatesGateway(() => ({ body: '[1]', etag: '"v1"' }));
  useCase = new HaStatesUseCase(gateway, ha);
});

describe('list', () => {
  it('sends the body when there is no validator or another one', async () => {
    const body = { notModified: false, etag: '"v1"', body: '[1]' };
    await expect(useCase.list(req, null)).resolves.toEqual(body);
    await expect(useCase.list(req, '"old"')).resolves.toEqual(body);
  });

  it.each(['"v1"', '*', 'W/"v1"', '"x", "v1"'])('answers notModified for If-None-Match %s', async (h) => {
    await expect(useCase.list(req, h)).resolves.toEqual({ notModified: true, etag: '"v1"' });
  });

  it('passes staleAt on, with the body or as a notModified', async () => {
    gateway.snapshotOfHome = () => ({ body: '[1]', etag: '"v1"', staleAt: 7 });
    await expect(useCase.list(req, null)).resolves.toEqual({ notModified: false, etag: '"v1"', body: '[1]', staleAt: 7 });
    await expect(useCase.list(req, '"v1"')).resolves.toEqual({ notModified: true, etag: '"v1"', staleAt: 7 });
  });

  it('asks the gateway about the home of the request', async () => {
    ha.home = { ...ha.home, id: 'abc123def4' };
    await useCase.list(req, null);
    expect((gateway.callsTo('snapshot')[0].args[0] as { id: string }).id).toBe('abc123def4');
  });

  it('lets an unknown home propagate', async () => {
    ha.resolveError = new Error('unknown home');
    await expect(useCase.list(req, null)).rejects.toThrow('unknown home');
    expect(gateway.callsTo('snapshot')).toHaveLength(0);
  });
});

describe('toggle', () => {
  const refused = { ok: false, status: 400, error: 'entity not toggleable' };

  it.each([
    ['a malformed id', { entity_id: 'Light Kitchen' }],
    ['a domain that cannot toggle', { entity_id: 'sensor.power' }],
    ['a non string id', { entity_id: 5 }],
    ['a body without id', {}],
    ['a body that is not an object', 'light.a'],
    ['no body', undefined],
  ])('refuses %s without calling Home Assistant', async (_n, body) => {
    await expect(useCase.toggle(req, body)).resolves.toEqual(refused);
    expect(ha.callsTo('fetchOf')).toHaveLength(0);
    expect(gateway.callsTo('forget')).toHaveLength(0);
  });

  it('posts the toggle service and forgets the cached list', async () => {
    const seen: { path: string; init?: RequestInit }[] = [];
    ha.fetch = async (path, init) => (seen.push({ path, init }), new Response('[]'));
    await expect(useCase.toggle(req, { entity_id: 'light.kitchen' })).resolves.toEqual({ ok: true });
    expect(seen).toHaveLength(1);
    expect(seen[0].path).toBe('services/homeassistant/toggle');
    expect(seen[0].init?.method).toBe('POST');
    expect(JSON.parse(String(seen[0].init?.body))).toEqual({ entity_id: 'light.kitchen' });
    expect(gateway.callsTo('forget')).toHaveLength(1);
  });

  it('maps a Home Assistant failure to 502 and still forgets the list', async () => {
    ha.fetch = async () => new Response('', { status: 500 });
    await expect(useCase.toggle(req, { entity_id: 'switch.fan' })).resolves.toEqual({
      ok: false,
      status: 502,
      error: 'Home Assistant HTTP 500',
    });
    expect(gateway.callsTo('forget')).toHaveLength(1);
  });
});

describe('service', () => {
  it('returns what the service call answers and forgets the list', async () => {
    await expect(useCase.service(req, { domain: 'light' })).resolves.toEqual({ ok: true });
    expect(ha.callsTo('callService')[0].args[0]).toEqual({ domain: 'light' });
    expect(gateway.callsTo('forget')).toHaveLength(1);
  });

  it('returns a refusal as is', async () => {
    const refusal = { ok: false as const, status: 400, error: 'nope' };
    ha.callService = async () => refusal;
    await expect(useCase.service(req, {})).resolves.toBe(refusal);
    expect(gateway.callsTo('forget')).toHaveLength(1);
  });
});
