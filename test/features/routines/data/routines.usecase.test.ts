import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { HttpError } from '@/core/services/http/http.errors';
import { RoutinesUseCase } from '@/features/routines/data/routines.usecase';
import { FakeRoutinesGateway } from './routines.gateway.fake';

const req = new Request('http://doshy.test/api/ha/routines');
const params = (s: string) => new URLSearchParams(s);
const HALL = 'entities=light.hall&days=14';

describe('RoutinesUseCase', () => {
  let gateway: FakeRoutinesGateway;
  let ha: FakeHomeAssistantService;
  let useCase: RoutinesUseCase;

  beforeEach(() => {
    vi.useFakeTimers();
    gateway = new FakeRoutinesGateway();
    ha = new FakeHomeAssistantService();
    useCase = new RoutinesUseCase(gateway, ha);
  });
  afterEach(() => vi.useRealTimers());

  it('answers a 400 with the reason and reads nothing for a request it may not serve', async () => {
    const a = await useCase.load(req, params('entities=lock.front'));
    expect(a).toEqual({ ok: false, status: 400, error: expect.stringContaining('only lights') });
    expect(gateway.callsTo('load')).toHaveLength(0);
    expect(ha.callsTo('resolve')).toHaveLength(0);
  });

  it('reads the asked entities and days from the home the request is about', async () => {
    const a = await useCase.load(req, params(HALL));
    expect(a.ok && a.wire.days).toBe(14);
    expect(gateway.callsTo('load')[0].args.slice(0, 3)).toEqual(['main', ['light.hall'], 14]);
  });

  it('keeps an answer for 10 minutes, then asks again', async () => {
    await useCase.load(req, params(HALL));
    vi.advanceTimersByTime(9 * 60_000);
    await useCase.load(req, params(HALL));
    expect(gateway.callsTo('load')).toHaveLength(1);
    vi.advanceTimersByTime(2 * 60_000);
    await useCase.load(req, params(HALL));
    expect(gateway.callsTo('load')).toHaveLength(2);
  });

  it('asks again with fresh=1 even inside the ttl', async () => {
    await useCase.load(req, params(HALL));
    await useCase.load(req, params(`${HALL}&fresh=1`));
    expect(gateway.callsTo('load')).toHaveLength(2);
  });

  it('shares the answer between the same devices listed in another order', async () => {
    await useCase.load(req, params('entities=light.a,light.b&days=14'));
    await useCase.load(req, params('entities=light.b,light.a&days=14'));
    expect(gateway.callsTo('load')).toHaveLength(1);
  });

  it('keeps one answer per home, per list of devices and per days', async () => {
    await useCase.load(req, params(HALL));
    await useCase.load(req, params('entities=light.hall&days=21'));
    await useCase.load(req, params('entities=light.bed&days=14'));
    ha.home = { ...MAIN_HA_HOME, id: 'cabin' };
    await useCase.load(req, params(HALL));
    expect(gateway.callsTo('load').map((c) => c.args[0])).toEqual(['main', 'main', 'main', 'cabin']);
  });

  it('holds at most 4 answers, oldest first', async () => {
    for (const n of [1, 2, 3, 4, 5]) await useCase.load(req, params(`entities=light.l${n}&days=14`));
    await useCase.load(req, params('entities=light.l5&days=14'));
    expect(gateway.callsTo('load')).toHaveLength(5);
    await useCase.load(req, params('entities=light.l1&days=14'));
    expect(gateway.callsTo('load')).toHaveLength(6);
  });

  it('lets an unknown home or a failing Home Assistant through for the route to shape', async () => {
    ha.resolveError = new HttpError(404, 'unknown_home', 'Unknown home');
    await expect(useCase.load(req, params(HALL))).rejects.toBeInstanceOf(HttpError);
    ha.resolveError = null;
    gateway.failNext('load', new Error('Home Assistant HTTP 500'));
    await expect(useCase.load(req, params(HALL))).rejects.toThrow('HTTP 500');
    await expect(useCase.load(req, params(HALL))).resolves.toMatchObject({ ok: true }); // a failure is not kept
  });
});
