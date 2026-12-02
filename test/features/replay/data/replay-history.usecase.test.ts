import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { makeWire } from '@test/features/replay/domain/timeline.fixture';
import { FakeReplayHistoryGateway } from './replay-history.gateway.fake';
import { ReplayHistoryUseCase } from '@/features/replay/data/replay-history.usecase';
import { MAX_REPLAY_ENTITIES } from '@/features/replay/domain/timeline.utils';

const url = (query: string) => new Request(`http://doshy.test/api/ha/history/replay${query}`);
let ha: FakeHomeAssistantService;
let gateway: FakeReplayHistoryGateway;
let useCase: ReplayHistoryUseCase;

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  gateway = new FakeReplayHistoryGateway(() => makeWire());
  useCase = new ReplayHistoryUseCase(gateway, ha);
});

describe('replay', () => {
  it.each([
    ['a missing entities query', '', 'entities is required'],
    ['an invalid entity id', '?entities=Light%20A', 'invalid entity id'],
    ['bad hours', '?entities=light.a&hours=5', 'hours must be 24, 168 or 720'],
    [
      'too many entities',
      `?entities=${Array.from({ length: MAX_REPLAY_ENTITIES + 1 }, (_, i) => `light.l${i}`).join(',')}`,
      `at most ${MAX_REPLAY_ENTITIES} entities`,
    ],
  ])('answers 400 for %s without asking Home Assistant', async (_name, query, error) => {
    const res = await useCase.replay(url(query));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(gateway.callsTo('load')).toEqual([]);
  });

  it('answers 200 with the wire answer of the gateway', async () => {
    const res = await useCase.replay(url('?entities=light.lamp,sun.sun&hours=168'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(makeWire());
    expect(gateway.callsTo('load')[0].args.slice(1)).toEqual([['light.lamp', 'sun.sun'], 168]);
  });

  it('defaults to a day', async () => {
    await useCase.replay(url('?entities=light.lamp'));
    expect(gateway.callsTo('load')[0].args[2]).toBe(24);
  });

  it('asks about the home of the request', async () => {
    ha.home = { ...ha.home, id: 'cabin' };
    await useCase.replay(url('?entities=light.lamp'));
    expect((gateway.callsTo('load')[0].args[0] as { id: string }).id).toBe('cabin');
  });

  it('turns a gateway failure into the plain failure reply', async () => {
    const boom = new Error('Home Assistant HTTP 500');
    gateway.failNext('load', boom);
    const res = await useCase.replay(url('?entities=light.lamp'));
    expect(ha.callsTo('failure')[0].args).toEqual([boom]);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant HTTP 500' });
  });

  it('turns a home that cannot be resolved into the failure reply', async () => {
    const unknown = new Error('unknown home');
    ha.resolveError = unknown;
    const res = await useCase.replay(url('?entities=light.lamp'));
    expect(gateway.callsTo('load')).toEqual([]);
    expect(ha.callsTo('failure')[0].args).toEqual([unknown]);
    expect(res.status).toBe(502);
  });
});
