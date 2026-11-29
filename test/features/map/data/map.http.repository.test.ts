import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { MapHttpRepository } from '@/features/map/data/map.http.repository';
import { setReplaying } from '@/features/replay/domain/replay-gate.utils';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { makePersonRow, makeTrackerRow, makeZoneRow } from '@test/features/map/domain/map-zones.fixture';

type Sent = { url: string; init: RequestInit };

/** Stubs `fetch` with the replies in order and records what was sent. */
function stubFetch(...replies: (Response | Error)[]) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      const next = replies.shift() ?? Response.json({});
      if (next instanceof Error) throw next;
      return next;
    }),
  );
  return sent;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });
const bodyOf = (sent: Sent) => JSON.parse(String(sent.init.body));
const GYM = makeZoneRow();
const NEW_GYM = { name: 'Gym', latitude: 3, longitude: 4, radius: 50, passive: false, icon: '' };
const KNOWN = new Set(['device_tracker.phone']);

describe('MapHttpRepository', () => {
  const repo = new MapHttpRepository();
  beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
  afterEach(() => {
    bindHomeScope(null);
    setReplaying(false);
  });

  describe('reads', () => {
    it('reads the zones with the reason editing is off', async () => {
      const sent = stubFetch(json({ zones: [GYM], editError: 'Not an administrator.' }));
      expect(await repo.readZones()).toEqual({ zones: [GYM], editError: 'Not an administrator.' });
      expect(sent[0].url).toBe('/api/ha/zones');
      expect(sent[0].init).toMatchObject({ method: 'GET', cache: 'no-store' });
      expect(sent[0].init.body).toBeUndefined();
    });

    it('reads persons and trackers, and treats anything that is not a list as empty', async () => {
      stubFetch(json({ persons: [makePersonRow()], trackers: 'nope' }));
      expect(await repo.readPersons()).toEqual({ persons: [makePersonRow()], trackers: [] });
    });
  });

  describe('writes', () => {
    it('sends a checked zone as JSON and returns the stored row', async () => {
      const sent = stubFetch(json({ zone: GYM }));
      expect(await repo.createZone(NEW_GYM)).toEqual(GYM);
      expect(sent[0].url).toBe('/api/ha/zones');
      expect(sent[0].init).toMatchObject({ method: 'POST', headers: expect.any(Headers) });
      expect(new Headers(sent[0].init.headers).get('content-type')).toBe('application/json');
      expect(bodyOf(sent[0])).toEqual(NEW_GYM);
    });

    it('updates with only what was given', async () => {
      const sent = stubFetch(json({ zone: GYM }));
      await repo.updateZone({ zoneId: 'gym', radius: 75, evil: true });
      expect(sent[0].init.method).toBe('PUT');
      expect(bodyOf(sent[0])).toEqual({ zoneId: 'gym', radius: 75 });
    });

    it('deletes with the confirmation the server asks for', async () => {
      const sent = stubFetch(json({ ok: true }));
      await repo.deleteZone('gym');
      expect(sent[0].init.method).toBe('DELETE');
      expect(bodyOf(sent[0])).toEqual({ zoneId: 'gym', confirm: true });
    });

    it('tells a mistake in words and sends nothing', async () => {
      const sent = stubFetch();
      await expect(repo.createZone({ ...NEW_GYM, name: '' })).rejects.toThrow('The name needs 1 to 64 characters.');
      await expect(repo.deleteZone('Not A Zone!')).rejects.toThrow();
      await expect(repo.createPerson({ name: 'Bob', deviceTrackers: ['device_tracker.ghost'] }, KNOWN)).rejects.toThrow();
      expect(sent).toHaveLength(0);
    });

    it('creates and changes persons with the trackers that exist, and deletes them', async () => {
      const ann = makePersonRow({ deviceTrackers: [makeTrackerRow().entityId] });
      const sent = stubFetch(json({ person: ann }), json({ person: ann }), json({ ok: true }));
      expect(await repo.createPerson({ name: 'Ann', deviceTrackers: ['device_tracker.phone'] }, KNOWN)).toEqual(ann);
      expect(await repo.updatePerson({ personId: 'ann', name: 'Ann B' }, KNOWN)).toEqual(ann);
      await repo.deletePerson('ann');
      expect(sent.map((s) => [s.url, s.init.method])).toEqual([
        ['/api/ha/persons', 'POST'],
        ['/api/ha/persons', 'PUT'],
        ['/api/ha/persons', 'DELETE'],
      ]);
      expect(bodyOf(sent[2])).toEqual({ personId: 'ann', confirm: true });
    });

    it('refuses a change while the history is replayed, and sends nothing', async () => {
      const sent = stubFetch();
      setReplaying(true);
      await expect(repo.createZone(NEW_GYM)).rejects.toThrow('Replay mode: controls are off');
      expect(sent).toHaveLength(0);
    });

    it('still reads while the history is replayed', async () => {
      stubFetch(json({ zones: [] }));
      setReplaying(true);
      await expect(repo.readZones()).resolves.toEqual({ zones: [] });
    });
  });

  describe('failures are one plain sentence', () => {
    it('uses the sentence the server sent', async () => {
      stubFetch(json({ error: 'Home Assistant unreachable.' }, 502));
      await expect(repo.readZones()).rejects.toThrow('Home Assistant unreachable.');
    });

    it('falls back to the status when the server said nothing readable', async () => {
      stubFetch(new Response('<html>', { status: 500 }));
      await expect(repo.readZones()).rejects.toThrow('Home Assistant did not accept that (error 500).');
    });

    it('says Doshy could not be reached when the network is down', async () => {
      stubFetch(new TypeError('Failed to fetch'));
      await expect(repo.readZones()).rejects.toThrow('Doshy could not be reached. Check the connection and try again.');
    });

    it('refuses a reply that is not an object, or a write reply without the row', async () => {
      stubFetch(json([1, 2]), json({}));
      await expect(repo.readZones()).rejects.toThrow('Home Assistant sent something unexpected.');
      await expect(repo.createZone(NEW_GYM)).rejects.toThrow('Home Assistant sent something unexpected.');
    });
  });

  describe('probeLayer', () => {
    it('keeps the streets credit (a header would garble its copyright sign) and reads the depth', async () => {
      const sent = stubFetch(new Response(null, { headers: { 'x-tile-max-zoom': '18', 'x-tile-credit': 'ignored' } }));
      expect(await repo.probeLayer('streets', '© OSM', 19)).toEqual({ ok: true, credit: '© OSM', maxZoom: 18, message: '' });
      expect(sent[0].url).toBe('/api/site/tile/0/0/0?layer=streets');
    });

    it('reads the satellite credit from the header and falls back on a bad depth', async () => {
      stubFetch(new Response(null, { headers: { 'x-tile-max-zoom': 'x', 'x-tile-credit': 'Esri' } }));
      expect(await repo.probeLayer('satellite', '© OSM', 19)).toMatchObject({ ok: true, credit: 'Esri', maxZoom: 17 });
    });

    it('is not ok, with the server sentence, when the pictures cannot be loaded', async () => {
      stubFetch(json({ error: 'No tiles today.' }, 503));
      expect(await repo.probeLayer('streets', '© OSM', 19)).toEqual({ ok: false, credit: '© OSM', maxZoom: 19, message: 'No tiles today.' });
    });

    it('is not ok, saying Doshy is unreachable, when the network is down', async () => {
      stubFetch(new TypeError('offline'));
      expect(await repo.probeLayer('satellite', '© OSM', 19)).toMatchObject({
        ok: false,
        credit: 'Imagery: Esri, Maxar, Earthstar Geographics',
        message: 'Doshy could not be reached. Check the connection and try again.',
      });
    });
  });
});
