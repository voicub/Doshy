import { beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeMapGateway } from '@test/features/map/data/map.gateway.fake';
import { FakePersonsGateway } from '@test/features/map/data/persons.gateway.fake';
import { FakeZonesGateway } from '@test/features/map/data/zones.gateway.fake';
import { makePersonRow, makeTrackerRow, makeZoneRow } from '@test/features/map/domain/map-zones.fixture';
import { MapUseCase } from '@/features/map/data/map.usecase';
import { HttpError } from '@/core/services/http/http.errors';
import { HttpService } from '@/core/services/http/http.service';
import { MapError } from '@/features/map/domain/map.errors';

const NEW_GYM = { name: 'Gym', latitude: 3, longitude: 4, radius: 50 };
const get = () => new Request('http://doshy.local/api/ha/zones');
const send = (method: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://doshy.local/api/ha/zones', {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

type Setup = {
  ha: FakeHomeAssistantService;
  map: FakeMapGateway;
  zones: FakeZonesGateway;
  persons: FakePersonsGateway;
  logger: FakeLoggerService;
  useCase: MapUseCase;
};

function setup(): Setup {
  const ha = new FakeHomeAssistantService();
  const map = new FakeMapGateway();
  const zones = new FakeZonesGateway();
  const persons = new FakePersonsGateway();
  const logger = new FakeLoggerService();
  return { ha, map, zones, persons, logger, useCase: new MapUseCase(new HttpService(), ha, map, zones, persons, logger) };
}

describe('MapUseCase', () => {
  let t: Setup;
  beforeEach(() => {
    t = setup();
  });

  describe('list', () => {
    it('answers the gateway reply for the home of the request, never cached', async () => {
      t.zones.zones = [makeZoneRow()];
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ zones: [makeZoneRow()] });
      expect(t.zones.callsTo('list')[0].args).toEqual([MAIN_HA_HOME]);
      expect(t.map.callsTo('allow')[0].args).toEqual([MAIN_HA_HOME]);
    });

    it('lists persons with their trackers', async () => {
      t.persons.persons = [makePersonRow()];
      t.persons.trackers = [makeTrackerRow()];
      const res = await t.useCase.persons(get(), 'list');
      expect(await res.json()).toEqual({ persons: [makePersonRow()], trackers: [makeTrackerRow()] });
    });

    it('needs no body and no JSON header', async () => {
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(200);
    });
  });

  describe('changes', () => {
    it('create, update and delete reach the gateway with the home and the body as sent', async () => {
      const made = await (await t.useCase.zones(send('POST', NEW_GYM), 'create')).json();
      expect(made.zone).toMatchObject({ name: 'Gym', editable: true });
      const updated = await t.useCase.zones(send('PUT', { zoneId: made.zone.zoneId, radius: 75 }), 'update');
      expect((await updated.json()).zone.radius).toBe(75);
      const deleted = await t.useCase.zones(send('DELETE', { zoneId: made.zone.zoneId, confirm: true }), 'delete');
      expect(await deleted.json()).toEqual({ ok: true });
      expect(t.zones.zones).toEqual([]);
      expect(t.zones.callsTo('create')[0].args).toEqual([MAIN_HA_HOME, NEW_GYM]);
    });

    it('persons: the same actions go to the persons gateway', async () => {
      t.persons.trackers = [makeTrackerRow()];
      const res = await t.useCase.persons(send('POST', { name: 'Bob', deviceTrackers: ['device_tracker.phone'] }), 'create');
      expect((await res.json()).person).toMatchObject({ name: 'Bob' });
      expect(t.zones.calls).toHaveLength(0);
    });

    it('answers a refusal of the gateway with its status and sentence', async () => {
      const res = await t.useCase.zones(send('POST', { ...NEW_GYM, name: '' }), 'create');
      expect(res.status).toBe(400);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ error: 'The name needs 1 to 64 characters.' });
    });

    it('asks for a JSON body (415)', async () => {
      const req = new Request('http://doshy.local/api/ha/zones', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' });
      const res = await t.useCase.zones(req, 'create');
      expect(res.status).toBe(415);
      expect(await res.json()).toEqual({ error: 'Send JSON.' });
      expect(t.zones.calls).toHaveLength(0);
    });

    it('refuses a body above 8 KiB (413) and a body that is not JSON (400)', async () => {
      const big = await t.useCase.zones(send('POST', JSON.stringify({ name: 'x'.repeat(9000) })), 'create');
      expect([big.status, (await big.json()).error]).toEqual([413, 'That request is too large.']);
      const broken = await t.useCase.zones(send('POST', '{nope'), 'create');
      expect([broken.status, (await broken.json()).error]).toEqual([400, 'Send valid JSON.']);
      expect(t.zones.calls).toHaveLength(0);
    });

    it('refuses a request from another site before anything else, and a read from another site too', async () => {
      const post = await t.useCase.zones(send('POST', NEW_GYM, { 'sec-fetch-site': 'cross-site' }), 'create');
      expect(post.status).toBe(403);
      const read = new Request('http://doshy.local/api/ha/zones', { headers: { 'sec-fetch-site': 'cross-site' } });
      expect((await t.useCase.zones(read, 'list')).status).toBe(403);
      expect(t.ha.callsTo('resolve')).toHaveLength(0);
      expect(t.zones.calls).toHaveLength(0);
    });
  });

  describe('failures never leak', () => {
    it('an unknown home keeps its status and code', async () => {
      t.ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'That home is not set up (any more).', code: 'unknown_home' });
      expect(t.zones.calls).toHaveLength(0);
    });

    it('a blocked address of an extra home is refused before the gateway is asked', async () => {
      t.map.allowError = new HttpError(400, 'bad_request', 'That address is not allowed.');
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(400);
      expect(t.zones.calls).toHaveLength(0);
    });

    it('anything unexpected is a plain 502, logged for the operator', async () => {
      t.zones.failNext('list', new Error('connect ECONNREFUSED 10.0.0.5:8123 token=abc'));
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(502);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.json()).toEqual({ error: 'Home Assistant unreachable.' });
      expect(t.logger.of('error')).toHaveLength(1);
    });

    it('a MapError of the gateway keeps its own status', async () => {
      t.zones.failNext('list', new MapError(403, 'Home Assistant says this access token does not belong to an administrator, so it cannot list or change this.'));
      const res = await t.useCase.zones(get(), 'list');
      expect(res.status).toBe(403);
    });
  });
});
