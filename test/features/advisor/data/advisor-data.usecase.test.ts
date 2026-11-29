import { describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { AdvisorDataUseCase } from '@/features/advisor/data/advisor-data.usecase';
import { dayStart } from '@/features/advisor/domain/advisor-time.utils';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeAdvisorAwattarGateway } from '@test/features/advisor/domain/advisor-awattar.gateway.fake';
import { STAMP, awattarAnswer, entsoeXml, openMeteoAnswer } from '@test/features/advisor/domain/advisor-data.fixture';
import { FakeAdvisorEntsoeGateway } from '@test/features/advisor/domain/advisor-entsoe.gateway.fake';
import { FakeAdvisorExternalFetch } from '@test/features/advisor/domain/advisor-external-fetch.service.fake';
import { FakeAdvisorHomeGateway } from '@test/features/advisor/domain/advisor-home.gateway.fake';
import { FakeAdvisorOpenMeteoGateway } from '@test/features/advisor/domain/advisor-open-meteo.gateway.fake';
import { makeSettings } from '@test/features/advisor/domain/advisor-settings.fixture';
import { FakeAdvisorSettingsRepository } from '@test/features/advisor/domain/advisor-settings.repository.fake';

class TestUseCase extends AdvisorDataUseCase {
  forecastServiceOn = false;
  protected override now(): number {
    return STAMP;
  }
  protected override forecastService(): boolean {
    return this.forecastServiceOn;
  }
}

function build(settings: Record<string, unknown> = {}) {
  const repo = new FakeAdvisorSettingsRepository();
  repo.view = { ...repo.view, settings: makeSettings(settings) };
  const ha = new FakeHomeAssistantService();
  const external = new FakeAdvisorExternalFetch();
  const awattar = new FakeAdvisorAwattarGateway();
  const entsoe = new FakeAdvisorEntsoeGateway();
  const openMeteo = new FakeAdvisorOpenMeteoGateway();
  const home = new FakeAdvisorHomeGateway();
  home.configAnswer = { time_zone: 'Europe/Berlin' };
  home.statesAnswer = [{ entity_id: 'zone.home', attributes: { latitude: 52, longitude: 13 } }];
  const useCase = new TestUseCase(repo, ha, external, awattar, entsoe, openMeteo, home);
  const load = (url = 'http://x/api/advisor/data') => useCase.load(new Request(url), SHARED_SCOPE);
  return { repo, ha, external, awattar, entsoe, openMeteo, home, useCase, load };
}

describe('AdvisorDataUseCase prices', () => {
  it('builds a fixed tariff without any request', async () => {
    const { load, awattar, entsoe } = build({ price: { source: 'tariff' } });
    const data = await load();
    expect(data.prices.length).toBeGreaterThan(0);
    expect(data.currency).toBe('EUR');
    expect(awattar.calls).toEqual([]);
    expect(entsoe.calls).toEqual([]);
  });

  it('reads the prices of a Home Assistant entity and its currency', async () => {
    const { load, home } = build({ price: { source: 'entity', entity: 'sensor.price' } });
    home.statesAnswer = [{ entity_id: 'sensor.price', attributes: { unit_of_measurement: 'USD/kWh', prices: [{ start: STAMP, end: STAMP + 3_600_000, value: 0.2 }] } }];
    const data = await load();
    expect(data.currency).toBe('USD');
    expect(data.prices[0]?.price).toBeCloseTo(0.2);
  });

  it.each([
    ['awattar-at', 'at'],
    ['awattar-de', 'de'],
  ])('reads aWATTar for %s and normalises a negative price to per kWh in EUR', async (source, market) => {
    const { load, awattar } = build({ price: { source } });
    awattar.answer = awattarAnswer(-50);
    const data = await load();
    expect(awattar.callsTo('market')[0]?.args).toEqual([market]);
    expect(data.prices[0]?.price).toBe(-0.05);
    expect(data.currency).toBe('EUR');
  });

  it('reads ENTSO-E with the saved token, the zone and a window from the start of the home day to 72 hours ahead', async () => {
    const { load, entsoe, repo } = build({ price: { source: 'entsoe', zone: '10YAT-APG------L' } });
    repo.withToken('private-token-1234');
    entsoe.xml = entsoeXml(80);
    const data = await load();
    expect(entsoe.calls[0]?.args).toEqual(['private-token-1234', '10YAT-APG------L', dayStart(STAMP, 'Europe/Berlin'), STAMP + 72 * 3_600_000]);
    expect(data.prices[0]?.price).toBeCloseTo(0.08);
    expect(JSON.stringify(data)).not.toContain('private-token');
  });

  it('asks for a token instead of calling ENTSO-E when none is saved', async () => {
    const { load, entsoe } = build({ price: { source: 'entsoe' } });
    const data = await load();
    expect(entsoe.calls).toEqual([]);
    expect(data.prices).toEqual([]);
    expect(data.notes).toContain('Save an ENTSO-E token to read prices.');
  });

  it('notes an ENTSO-E acknowledgement without echoing the upstream text', async () => {
    const { load, entsoe, repo } = build({ price: { source: 'entsoe' } });
    repo.withToken('private-token-1234');
    entsoe.xml = '<Acknowledgement_MarketDocument><Reason><text>echo private-token-1234</text></Reason></Acknowledgement_MarketDocument>';
    const data = await load();
    expect(data.notes).toContain('ENTSO-E has no published prices for this period.');
    expect(JSON.stringify(data)).not.toContain('private-token');
  });

  it('turns a failing or unreadable feed into a generic note', async () => {
    const { load, entsoe, repo } = build({ price: { source: 'entsoe' } });
    repo.withToken('private-token-1234');
    entsoe.failNext('dayAhead', new Error('boom private-token-1234'));
    const failed = await load();
    entsoe.xml = 'not xml';
    const garbled = await load();
    for (const data of [failed, garbled]) {
      expect(data.prices).toEqual([]);
      expect(data.notes).toEqual(['Electricity price source unavailable; other sources remain usable.']);
    }
  });

  it('says when a source answers but has no usable slots', async () => {
    const { load, awattar } = build({ price: { source: 'awattar-at' } });
    awattar.answer = { data: [] };
    expect((await load()).notes).toContain('No usable electricity price slots are available.');
  });
});

describe('AdvisorDataUseCase external data switched off', () => {
  it('notes the switch for prices and the Open-Meteo forecast and reads nothing', async () => {
    const { load, external, awattar, openMeteo } = build({ price: { source: 'awattar-at' }, weather: { source: 'openmeteo' } });
    external.on = false;
    awattar.failNext('market', new Error('External data disabled'));
    openMeteo.failNext('forecast', new Error('External data disabled'));
    const data = await load();
    expect(data.hours).toEqual([]);
    expect(data.notes).toContain('External forecasts are switched off (DOSHY_EXTERNAL_DATA=0).');
    expect(data.notes).toContain('Electricity price source unavailable; other sources remain usable.');
  });

  it('says the forecast is unavailable when the switch is on and the read fails', async () => {
    const { load, openMeteo } = build({ weather: { source: 'openmeteo' } });
    openMeteo.failNext('forecast');
    expect((await load()).notes).toContain('Open-Meteo forecast unavailable.');
  });
});

describe('AdvisorDataUseCase place and Home Assistant', () => {
  it('uses the query place first, then zone.home, then the saved place', async () => {
    const { load, home } = build({ weather: { source: 'openmeteo' }, place: { lat: 1, lon: 2 } });
    expect((await load('http://x/api/advisor/data?lat=10&lon=20')).place).toEqual({ lat: 10, lon: 20 });
    expect((await load()).place).toEqual({ lat: 52, lon: 13 });
    home.statesAnswer = [];
    expect((await load()).place).toEqual({ lat: 1, lon: 2 });
  });

  it('refuses a half given place before anything else is asked', async () => {
    const { load, home } = build();
    await expect(load('http://x/api/advisor/data?lat=52')).rejects.toMatchObject({ status: 400, code: 'bad_location' });
    expect(home.calls).toEqual([]);
  });

  it('passes the refusal of an unknown home on', async () => {
    const { load, ha } = build();
    ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
    await expect(load()).rejects.toMatchObject({ status: 404 });
  });

  it('reads the time zone, and keeps UTC with a note when the config or states cannot be read', async () => {
    const ok = await build().load();
    expect(ok.zone).toBe('Europe/Berlin');
    const { load, home } = build();
    home.failNext('config');
    home.failNext('states');
    const data = await load();
    expect(data.zone).toBe('UTC');
    expect(data.notes).toEqual(['Home time zone unavailable; using UTC.', 'Home Assistant states unavailable.']);
  });

  it('degrades into the same notes when the server has no built-in home', async () => {
    const { load, ha, home } = build();
    ha.resolveError = new Error('HA_URL / HA_TOKEN not set in .env.local');
    const data = await load();
    expect(home.calls).toEqual([]);
    expect(data.notes).toEqual(['Home time zone unavailable; using UTC.', 'Home Assistant states unavailable.']);
  });

  it('stamps the answer with the clock and never carries a weather change', async () => {
    const data = await build().load();
    expect(data).toMatchObject({ updatedAt: STAMP, weatherChange: null });
  });
});

describe('AdvisorDataUseCase weather', () => {
  const hourly = [{ datetime: new Date(STAMP).toISOString(), temperature: 9 }];

  it('reads the forecast attribute of the weather entity', async () => {
    const { load, home } = build({ weather: { source: 'entity' } });
    home.statesAnswer = [{ entity_id: 'weather.home', attributes: { forecast: hourly } }];
    expect((await load()).hours[0]?.tempC).toBe(9);
    expect(home.callsTo('forecasts')).toEqual([]);
  });

  it('converts Fahrenheit forecasts', async () => {
    const { load, home } = build({ weather: { source: 'entity' } });
    home.statesAnswer = [{ entity_id: 'weather.home', attributes: { temperature_unit: '°F', forecast: [{ datetime: new Date(STAMP).toISOString(), temperature: 50 }] } }];
    expect((await load()).hours[0]?.tempC).toBe(10);
  });

  it('uses the read only forecast service only on a production server', async () => {
    const { load, home, useCase } = build({ weather: { source: 'entity' } });
    home.statesAnswer = [{ entity_id: 'weather.home', attributes: {} }];
    home.forecastAnswer = { service_response: { 'weather.home': { forecast: hourly } } };
    expect((await load()).hours).toEqual([]);
    expect(home.callsTo('forecasts')).toEqual([]);
    useCase.forecastServiceOn = true;
    expect((await load()).hours[0]?.tempC).toBe(9);
    expect(home.callsTo('forecasts')[0]?.args).toEqual(['main', 'weather.home']);
  });

  it('notes a failing forecast service', async () => {
    const { load, home, useCase } = build({ weather: { source: 'entity' } });
    useCase.forecastServiceOn = true;
    home.statesAnswer = [{ entity_id: 'weather.home', attributes: {} }];
    home.failNext('forecasts');
    expect((await load()).notes).toContain('Home Assistant weather forecast unavailable.');
  });

  it('auto uses the entity when it has hours and then does not replace them with Open-Meteo', async () => {
    const { load, home, openMeteo, external } = build({ weather: { source: 'auto' }, solar: { source: 'none' } });
    home.statesAnswer = [{ entity_id: 'weather.home', attributes: { forecast: hourly } }];
    openMeteo.answer = openMeteoAnswer();
    const data = await load();
    expect(data.hours[0]?.tempC).toBe(9);
    expect(openMeteo.calls).toEqual([]);
    expect(external.calls).toEqual([]);
  });

  it('auto falls back to Open-Meteo when the entity has no hours', async () => {
    const { load, openMeteo } = build({ weather: { source: 'auto' }, solar: { source: 'none' } });
    openMeteo.answer = openMeteoAnswer();
    const data = await load();
    expect(data.hours[0]?.tempC).toBe(12);
    expect(openMeteo.calls[0]?.args).toEqual([{ lat: 52, lon: 13 }]);
  });

  it('openmeteo ignores the weather entity', async () => {
    const { load, home, openMeteo } = build({ weather: { source: 'openmeteo' } });
    home.statesAnswer = [{ entity_id: 'zone.home', attributes: { latitude: 52, longitude: 13 } }, { entity_id: 'weather.home', attributes: { forecast: hourly } }];
    openMeteo.answer = openMeteoAnswer();
    expect((await load()).hours[0]?.tempC).toBe(12);
  });

  it('asks for a home location instead of calling Open-Meteo without one', async () => {
    const { load, home, openMeteo } = build({ weather: { source: 'openmeteo' } });
    home.statesAnswer = [];
    const data = await load();
    expect(openMeteo.calls).toEqual([]);
    expect(data.notes).toContain('Set a home location to use Open-Meteo forecasts.');
    expect(data.notes).toContain('No usable weather forecast is available.');
  });

  it('notes an Open-Meteo answer without hours', async () => {
    const { load, openMeteo } = build({ weather: { source: 'openmeteo' } });
    openMeteo.answer = { hourly: {} };
    expect((await load()).notes).toContain('Open-Meteo returned no usable forecast hours.');
  });
});

describe('AdvisorDataUseCase solar', () => {
  it('reads the periods of a solar forecast entity', async () => {
    const { load, home } = build({ solar: { source: 'entity', entity: 'sensor.solcast' } });
    const periods = [0, 1].map((h) => ({ period_start: new Date(STAMP + h * 3_600_000).toISOString(), pv_estimate: 2 + h }));
    home.statesAnswer = [{ entity_id: 'sensor.solcast', attributes: { detailedHourly: periods } }];
    const data = await load();
    expect(data.pv.map((p) => p.kw)).toEqual([2, 3]);
  });

  it('finds a solar entity by its detailed forecast when none is chosen (auto)', async () => {
    const { load, home } = build({ solar: { source: 'auto' } });
    home.statesAnswer = [{ entity_id: 'sensor.solcast', attributes: { detailedForecast: [{ period_start: new Date(STAMP).toISOString(), pv_estimate: 4 }] } }];
    const data = await load();
    expect(data.pv[0]?.kw).toBe(4);
  });

  it('spreads a daily total over the daylight hours when the place is known', async () => {
    const { load, home } = build({ solar: { source: 'entity', entity: 'sensor.today' } });
    home.statesAnswer = [{ entity_id: 'zone.home', attributes: { latitude: 52, longitude: 13 } }, { entity_id: 'sensor.today', state: '8', attributes: { unit_of_measurement: 'kWh' } }];
    const data = await load();
    const kwh = data.pv.reduce((sum, p) => sum + p.kw * ((p.end - p.start) / 3_600_000), 0);
    expect(kwh).toBeCloseTo(8, 1);
  });

  it('estimates solar from the Open-Meteo radiation', async () => {
    const { load, openMeteo } = build({ solar: { source: 'openmeteo' } });
    openMeteo.answer = openMeteoAnswer();
    expect((await load()).pv[0]?.kw).toBeGreaterThan(0);
  });

  it('notes when nothing yields a solar forecast', async () => {
    const { load } = build({ solar: { source: 'entity', entity: 'sensor.none' } });
    expect((await load()).notes).toContain('No usable solar forecast is available.');
  });

  it('reads Open-Meteo once when weather and solar both need it', async () => {
    const { load, openMeteo } = build({ weather: { source: 'openmeteo' }, solar: { source: 'openmeteo' } });
    openMeteo.answer = openMeteoAnswer();
    const data = await load();
    expect(openMeteo.calls).toHaveLength(1);
    expect(data.hours.length).toBeGreaterThan(0);
    expect(data.pv.length).toBeGreaterThan(0);
  });
});
