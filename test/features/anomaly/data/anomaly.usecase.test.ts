import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeAnomalyHistoryGateway } from './anomaly-history.gateway.fake';
import { AnomalyUseCase } from '@/features/anomaly/data/anomaly.usecase';
import { ANOMALY_CACHE_MS } from '@/features/anomaly/domain/anomaly.constants';

const request = (query: string) => new Request(`http://doshy.test/api/ha/anomalies?${query}`);

describe('AnomalyUseCase.history', () => {
  let ha: FakeHomeAssistantService;
  let gateway: FakeAnomalyHistoryGateway;
  let useCase: AnomalyUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-03-20T12:00:00Z'));
    ha = new FakeHomeAssistantService();
    gateway = new FakeAnomalyHistoryGateway();
    useCase = new AnomalyUseCase(gateway, ha);
  });
  afterEach(() => vi.useRealTimers());

  it('refuses a bad query as a reply, before it looks at the home', async () => {
    for (const query of [
      '',
      'entities=switch.pump',
      'entities=sensor.a&days=31',
      'entities=sensor.a&days=x',
    ]) {
      const reply = await useCase.history(request(query));
      expect(reply.ok).toBe(false);
    }
    expect(await useCase.history(request('entities=sensor.a&days=31'))).toEqual({
      ok: false,
      error: 'days must be a whole number from 7 to 30',
    });
    expect(ha.callsTo('resolve')).toHaveLength(0);
    expect(gateway.callsTo('read')).toHaveLength(0);
  });

  it('reads the history of the home of the request for the asked days, ending now', async () => {
    ha.home = { ...ha.home, id: 'abc123def4' };
    const reply = await useCase.history(request('entities=sensor.a,sensor.b&days=14'));
    expect(reply.ok).toBe(true);
    const [home, entities, days, now] = gateway.callsTo('read')[0].args;
    expect(home).toMatchObject({ id: 'abc123def4' });
    expect(entities).toEqual(['sensor.a', 'sensor.b']);
    expect(days).toBe(14);
    expect(now).toBe(Date.now());
  });

  it('defaults to 21 days', async () => {
    await useCase.history(request('entities=sensor.a'));
    expect(gateway.callsTo('read')[0].args[2]).toBe(21);
  });

  it('lets an unknown home or a failing Home Assistant propagate', async () => {
    ha.resolveError = new Error('unknown home');
    await expect(useCase.history(request('entities=sensor.a'))).rejects.toThrow('unknown home');
    ha.resolveError = null;
    gateway.failNext('read', new Error('Home Assistant HTTP 502'));
    await expect(useCase.history(request('entities=sensor.a'))).rejects.toThrow('HTTP 502');
  });

  it('keeps an answer 15 minutes per home, sensors (in any order) and days', async () => {
    await useCase.history(request('entities=sensor.a,sensor.b'));
    await useCase.history(request('entities=sensor.b,sensor.a'));
    vi.advanceTimersByTime(ANOMALY_CACHE_MS - 1000);
    await useCase.history(request('entities=sensor.a,sensor.b'));
    expect(gateway.callsTo('read')).toHaveLength(1);

    await useCase.history(request('entities=sensor.a,sensor.b&days=14'));
    await useCase.history(request('entities=sensor.a'));
    ha.home = { ...ha.home, id: 'abc123def4' };
    await useCase.history(request('entities=sensor.a,sensor.b'));
    expect(gateway.callsTo('read')).toHaveLength(4);

    vi.advanceTimersByTime(2000);
    ha.home = { ...ha.home, id: 'main' };
    await useCase.history(request('entities=sensor.a,sensor.b'));
    expect(gateway.callsTo('read')).toHaveLength(5);
  });

  it('asks again when the request says fresh=1, and keeps that answer', async () => {
    const first = await useCase.history(request('entities=sensor.a'));
    const fresh = await useCase.history(request('entities=sensor.a&fresh=1'));
    expect(gateway.callsTo('read')).toHaveLength(2);
    expect(fresh).not.toBe(first);
    await useCase.history(request('entities=sensor.a'));
    expect(gateway.callsTo('read')).toHaveLength(2);
    await useCase.history(request('entities=sensor.a&fresh=0'));
    expect(gateway.callsTo('read')).toHaveLength(2);
  });

  it('shares one read between callers asking together and does not keep a failure', async () => {
    const release = gateway.holdNext('read');
    const a = useCase.history(request('entities=sensor.a'));
    const b = useCase.history(request('entities=sensor.a'));
    release();
    await Promise.all([a, b]);
    expect(gateway.callsTo('read')).toHaveLength(1);

    gateway.failNext('read', new Error('down'));
    await expect(useCase.history(request('entities=sensor.z'))).rejects.toThrow('down');
    await expect(useCase.history(request('entities=sensor.z'))).resolves.toMatchObject({ ok: true });
  });

  it('caches only four answers', async () => {
    for (const e of ['a', 'b', 'c', 'd', 'e']) await useCase.history(request(`entities=sensor.${e}`));
    await useCase.history(request('entities=sensor.e'));
    expect(gateway.callsTo('read')).toHaveLength(5);
    await useCase.history(request('entities=sensor.a'));
    expect(gateway.callsTo('read')).toHaveLength(6);
  });
});
