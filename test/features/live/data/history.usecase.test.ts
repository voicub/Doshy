import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeHomeAssistantService,
  MAIN_HA_HOME,
} from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeHistoryGateway } from '@test/features/live/domain/history.gateway.fake';
import { HttpError } from '@/core/services/http/http.errors';
import { HistoryUseCase } from '@/features/live/data/history.usecase';
import type { HistoryResult } from '@/features/live/domain/history.repository.interface';

const result: HistoryResult = {
  from: 10,
  to: 20,
  series: { 'sensor.a': { kind: 'num', t: [10], v: [1] } },
};
const request = (query: string) => new Request(`http://doshy.test/api/ha/history?${query}`);

describe('HistoryUseCase.history', () => {
  let ha: FakeHomeAssistantService;
  let gateway: FakeHistoryGateway;
  let useCase: HistoryUseCase;

  beforeEach(() => {
    ha = new FakeHomeAssistantService();
    gateway = new FakeHistoryGateway(result);
    useCase = new HistoryUseCase(gateway, ha);
  });

  it.each([
    ['', 'entities is required'],
    ['entities=nope', 'invalid entity id'],
    ['entities=light.a&attrs=Bad', 'invalid attrs'],
    ['entities=light.a&hours=0', 'hours must be 1..720'],
    ['entities=light.a&points=5', 'points must be 20..500'],
  ])('answers 400 for ?%s', async (query, error) => {
    const res = await useCase.history(request(query));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error });
    expect(gateway.callsTo('load')).toEqual([]);
  });

  it('answers 200 with what the gateway gives', async () => {
    const res = await useCase.history(request('entities=sensor.a'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(result);
  });

  it('asks the gateway for the validated query of the resolved home', async () => {
    ha.home = { ...MAIN_HA_HOME, id: 'cabin' };
    await useCase.history(
      request('entities=sensor.a,sensor.a,light.b&attrs=brightness&hours=48&points=100'),
    );
    expect(gateway.callsTo('load')[0].args).toEqual([
      ha.home,
      ['sensor.a', 'light.b'],
      ['brightness'],
      48,
      100,
    ]);
  });

  it('turns a gateway failure into the plain Home Assistant failure', async () => {
    gateway.failNext('load', new Error('Home Assistant HTTP 503'));
    const res = await useCase.history(request('entities=sensor.a'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Home Assistant HTTP 503' });
    expect(ha.callsTo('failure')).toHaveLength(1);
  });

  it('turns an unknown home into its own status', async () => {
    ha.resolveError = new HttpError(404, 'not_found', 'Unknown home');
    const res = await useCase.history(request('entities=sensor.a'));
    expect(res.status).toBe(404);
    expect(gateway.callsTo('load')).toEqual([]);
  });
});
