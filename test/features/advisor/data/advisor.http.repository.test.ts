import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvisorHttpRepository } from '@/features/advisor/data/advisor.http.repository';
import { DEFAULT_SETTINGS } from '@/features/advisor/domain/advisor-settings.utils';
import { makeSettings } from '@test/features/advisor/domain/advisor-settings.fixture';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const UNREACHABLE = 'The advisor could not reach its data. Your last result is still shown.';
const hour = (t: number, extra: Record<string, unknown> = {}) => ({ t, tempC: 10, cloud: null, ghi: 5, rainChance: 0, pressureHpa: 1000, ...extra });

describe('AdvisorHttpRepository', () => {
  const repo = new AdvisorHttpRepository();
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());
  const answer = (body: unknown, status = 200) => fetchMock.mockImplementation(async () => json(body, status));
  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init ?? {} };
  };

  describe('settings', () => {
    it('reads the settings with every field checked and whether a token is saved', async () => {
      answer({ settings: { currency: 'usd', climate: { min: -999 } }, tokenSaved: true });
      const reply = await repo.loadSettings();
      expect(lastCall().url).toBe('/api/advisor/settings');
      expect(lastCall().init.cache).toBe('no-store');
      expect(reply.tokenSaved).toBe(true);
      expect(reply.settings.climate.min).toBeGreaterThan(-999);
    });

    it('treats anything but true as no token', async () => {
      answer({ settings: {}, tokenSaved: 'yes' });
      expect(await repo.loadSettings()).toEqual({ settings: DEFAULT_SETTINGS, tokenSaved: false });
    });

    it('sends the checked settings and only the token change asked for', async () => {
      answer({ settings: {}, tokenSaved: true });
      await repo.saveSettings(makeSettings(), 'abcdefgh-1234');
      expect(lastCall().init.method).toBe('PUT');
      expect(new Headers(lastCall().init.headers).get('Content-Type')).toBe('application/json');
      const sent = JSON.parse(String(lastCall().init.body));
      expect(Object.keys(sent).sort()).toEqual(['settings', 'token']);
      await repo.saveSettings(makeSettings(), undefined, true);
      expect(Object.keys(JSON.parse(String(lastCall().init.body))).sort()).toEqual(['clearToken', 'settings']);
      await repo.saveSettings(makeSettings());
      expect(Object.keys(JSON.parse(String(lastCall().init.body)))).toEqual(['settings']);
    });

    it('rejects with the text the server gave for a refusal', async () => {
      answer({ error: 'Send settings and an optional ENTSO-E token.' }, 400);
      await expect(repo.saveSettings(makeSettings())).rejects.toThrow('Send settings and an optional ENTSO-E token.');
    });
  });

  describe('loadData', () => {
    const signal = () => new AbortController().signal;

    it('asks without a place, or with the place in the query, and passes the signal', async () => {
      answer({});
      const ctl = new AbortController();
      await repo.loadData(undefined, ctl.signal);
      expect(lastCall().url).toBe('/api/advisor/data');
      expect(lastCall().init.signal).toBe(ctl.signal);
      await repo.loadData({ lat: 52.5, lon: -13 }, signal());
      expect(lastCall().url).toBe('/api/advisor/data?lat=52.5&lon=-13');
    });

    it('answers safe defaults for an empty reply', async () => {
      answer({});
      expect(await repo.loadData(undefined, signal())).toEqual({ zone: 'UTC', place: null, prices: [], pv: [], hours: [], currency: null, notes: [], updatedAt: null });
    });

    it('keeps a valid zone, place, currency and time and drops invalid ones', async () => {
      answer({ zone: 'Europe/Berlin', place: { lat: 1, lon: 2 }, currency: 'CHF', updatedAt: 99 });
      expect(await repo.loadData(undefined, signal())).toMatchObject({ zone: 'Europe/Berlin', place: { lat: 1, lon: 2 }, currency: 'CHF', updatedAt: 99 });
      answer({ zone: 'Not/AZone', place: { lat: 'x', lon: 2 }, currency: 'chf', updatedAt: 'now' });
      expect(await repo.loadData(undefined, signal())).toMatchObject({ zone: 'UTC', place: null, currency: null, updatedAt: null });
    });

    it('keeps only well formed price slots, in order and without overlaps', async () => {
      const start = 1_000_000;
      answer({ prices: [{ start, end: start + 3_600_000, price: 0.2 }, { start: 'x', end: 1, price: 1 }, { start: 5, end: 6 }, null, 'text'] });
      const { prices } = await repo.loadData(undefined, signal());
      expect(prices).toEqual([{ start, end: start + 3_600_000, price: 0.2 }]);
    });

    it('keeps well formed hours (null readings allowed), at most 192', async () => {
      const many = Array.from({ length: 200 }, (_, i) => hour(i * 3_600_000));
      answer({ hours: [hour(1), hour(2, { cloud: 'x' }), hour(3, { t: 'x' }), hour(4, { tempC: null }), 7, ...many] });
      const { hours } = await repo.loadData(undefined, signal());
      expect(hours).toHaveLength(189);
      expect(hours.slice(0, 2).map((h) => h.t)).toEqual([1, 4]);
    });

    it('keeps solar slots with a positive length and a non negative power, at most 800', async () => {
      const slots = Array.from({ length: 900 }, (_, i) => ({ start: i, end: i + 1, kw: 1 }));
      answer({ pv: [{ start: 5, end: 5, kw: 1 }, { start: 1, end: 2, kw: -1 }, { start: 1, end: 2, kw: 'x' }, ...slots] });
      const { pv } = await repo.loadData(undefined, signal());
      expect(pv).toHaveLength(797);
      expect(pv.every((p) => p.end > p.start && p.kw >= 0)).toBe(true);
    });

    it('keeps text notes only, at most 20', async () => {
      answer({ notes: ['a', 3, null, ...Array.from({ length: 30 }, (_, i) => `n${i}`)] });
      const { notes } = await repo.loadData(undefined, signal());
      expect(notes).toHaveLength(20);
      expect(notes.slice(0, 2)).toEqual(['a', 'n0']);
    });

    it('rejects with the server text, or the plain sentence when it gave none', async () => {
      answer({ error: 'Send valid latitude and longitude together.' }, 400);
      await expect(repo.loadData(undefined, signal())).rejects.toThrow('Send valid latitude and longitude together.');
      answer({ message: 'x' }, 500);
      await expect(repo.loadData(undefined, signal())).rejects.toThrow(UNREACHABLE);
      answer(['not', 'a', 'record']);
      await expect(repo.loadData(undefined, signal())).rejects.toThrow(UNREACHABLE);
    });

    it('passes a network failure on', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
      await expect(repo.loadData(undefined, signal())).rejects.toThrow('Failed to fetch');
    });
  });
});
