import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeSeriesGateway } from '@test/features/time-machine/domain/series.gateway.fake';
import { SeriesUseCase } from '@/features/time-machine/data/series.usecase';

const NOW = Date.now();
const HOUR = 3_600_000;
const url = (q: string) => new Request(`http://doshy.test/api/ha/series${q}`);
const good = `?entities=sensor.a,climate.c|hvac_action&from=${NOW - 24 * HOUR}&to=${NOW}&points=100`;
let ha: FakeHomeAssistantService;
let gateway: FakeSeriesGateway;
let useCase: SeriesUseCase;

beforeEach(() => {
  ha = new FakeHomeAssistantService();
  gateway = new FakeSeriesGateway();
  useCase = new SeriesUseCase(gateway, ha);
});

describe('series', () => {
  it.each([
    ['no entities', '', 'entities is required'],
    ['an invalid key', `?entities=Bad%20Key&from=1&to=2`, 'invalid entity key'],
    ['no window', '?entities=sensor.a', 'from and to must be whole milliseconds'],
    ['an inverted window', '?entities=sensor.a&from=5&to=2', 'to must be after from'],
    ['bad points', good.replace('points=100', 'points=3'), 'points must be a whole number from 20 to 720'],
  ])('answers 400 for %s without asking Home Assistant', async (_name, query, error) => {
    const res = await useCase.series(url(query));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(gateway.callsTo('load')).toEqual([]);
    expect(ha.callsTo('resolve')).toEqual([]);
  });

  it('answers 200 with the bundle of the gateway for the home of the request', async () => {
    const res = await useCase.series(url(good));
    expect(res.status).toBe(200);
    const [home, entities, from, to, points] = gateway.callsTo('load')[0].args;
    expect(home).toBe(ha.home);
    expect([entities, from, points]).toEqual([['sensor.a', 'climate.c|hvac_action'], NOW - 24 * HOUR, 100]);
    expect(await res.json()).toEqual({ from, to, series: {} });
  });

  it('turns a gateway failure into the plain failure reply', async () => {
    const boom = new Error('Home Assistant HTTP 500');
    gateway.failNext('load', boom);
    const res = await useCase.series(url(good));
    expect(ha.callsTo('failure')[0].args).toEqual([boom]);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant HTTP 500' });
  });

  it('turns a home that cannot be resolved into the failure reply', async () => {
    const unknown = new Error('unknown home');
    ha.resolveError = unknown;
    const res = await useCase.series(url(good));
    expect(gateway.callsTo('load')).toEqual([]);
    expect(ha.callsTo('failure')[0].args).toEqual([unknown]);
    expect(res.status).toBe(502);
  });
});
