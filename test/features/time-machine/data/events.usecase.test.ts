import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeEventsGateway } from '@test/features/time-machine/domain/events.gateway.fake';
import { EventsUseCase } from '@/features/time-machine/data/events.usecase';

const NOW = Date.now();
const DAY = 24 * 3_600_000;
const url = (q: string) => new Request(`http://doshy.test/api/ha/logbook${q}`);
const good = `?entities=light.a,lock.door&from=${NOW - DAY}&to=${NOW}`;
let ha: FakeHomeAssistantService;
let gateway: FakeEventsGateway;
let useCase: EventsUseCase;

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  gateway = new FakeEventsGateway();
  useCase = new EventsUseCase(gateway, ha);
});

describe('logbook', () => {
  it.each([
    ['no entities', '', 'entities is required'],
    ['an attribute key', `?entities=light.a|brightness&from=1&to=2`, 'invalid entity id'],
    ['no window', '?entities=light.a', 'from and to must be whole milliseconds'],
    ['a window over 31 days', `?entities=light.a&from=${NOW - 40 * DAY}&to=${NOW}`, 'the window may be at most 31 days'],
  ])('answers 400 for %s without asking Home Assistant', async (_name, query, error) => {
    const res = await useCase.logbook(url(query));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(gateway.callsTo('load')).toEqual([]);
  });

  it('answers 200 with the wire of the gateway', async () => {
    const res = await useCase.logbook(url(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ from: NOW - DAY, to: NOW, entries: [], truncated: false });
    expect(gateway.callsTo('load')[0].args).toEqual([ha.home, ['light.a', 'lock.door'], NOW - DAY, NOW]);
  });

  it('turns a gateway failure into the plain failure reply', async () => {
    gateway.failNext('load', new Error('Home Assistant did not answer in time'));
    const res = await useCase.logbook(url(good));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant did not answer in time' });
  });

  it('turns a home that cannot be resolved into the failure reply', async () => {
    ha.resolveError = new Error('unknown home');
    const res = await useCase.logbook(url(good));
    expect(gateway.callsTo('load')).toEqual([]);
    expect(res.status).toBe(502);
  });
});
