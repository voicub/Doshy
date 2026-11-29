import { describe, expect, it } from 'vitest';
import { AdvisorAwattarGateway } from '@/features/advisor/data/advisor-awattar.gateway';
import { AdvisorEntsoeGateway } from '@/features/advisor/data/advisor-entsoe.gateway';
import { AdvisorOpenMeteoGateway } from '@/features/advisor/data/advisor-open-meteo.gateway';
import { FakeAdvisorExternalFetch } from '@test/features/advisor/domain/advisor-external-fetch.service.fake';

const setup = () => {
  const external = new FakeAdvisorExternalFetch();
  return { external, hrefs: () => external.callsTo('text').map((c) => String(c.args[0])) };
};

describe('AdvisorAwattarGateway', () => {
  it.each([
    ['at', 'https://api.awattar.at/v1/marketdata'],
    ['de', 'https://api.awattar.de/v1/marketdata'],
  ] as const)('reads %s marketdata and parses the JSON', async (market, href) => {
    const { external, hrefs } = setup();
    external.bodies.set(href, '{"data":[1]}');
    expect(await new AdvisorAwattarGateway(external).market(market)).toEqual({ data: [1] });
    expect(hrefs()).toEqual([href]);
  });

  it('rejects text that is not JSON and passes a refused read on', async () => {
    const { external } = setup();
    external.bodies.set('https://api.awattar.at/v1/marketdata', '<html>');
    await expect(new AdvisorAwattarGateway(external).market('at')).rejects.toThrow();
    external.on = false;
    await expect(new AdvisorAwattarGateway(external).market('at')).rejects.toThrow('External data disabled');
  });
});

describe('AdvisorEntsoeGateway', () => {
  it('asks for the A44 document of the zone in whole hours', async () => {
    const { external, hrefs } = setup();
    const start = Date.parse('2026-11-20T00:00:00Z');
    const end = Date.parse('2026-11-23T12:34:00Z');
    const query = new URLSearchParams({ securityToken: 'tok-12345678', documentType: 'A44', in_Domain: 'ZONE', out_Domain: 'ZONE', periodStart: '202611200000', periodEnd: '202611231200' });
    external.bodies.set(`https://web-api.tp.entsoe.eu/api?${query}`, '<xml/>');
    expect(await new AdvisorEntsoeGateway(external).dayAhead('tok-12345678', 'ZONE', start, end)).toBe('<xml/>');
    expect(hrefs()).toEqual([`https://web-api.tp.entsoe.eu/api?${query}`]);
  });

  it('passes a failed read on without the token in the message', async () => {
    const { external } = setup();
    await expect(new AdvisorEntsoeGateway(external).dayAhead('tok-12345678', 'ZONE', 0, 3_600_000)).rejects.toThrow(/^Source unavailable$/);
  });
});

describe('AdvisorOpenMeteoGateway', () => {
  it('asks for three days of the five hourly series in UTC unix time and parses the JSON', async () => {
    const { external, hrefs } = setup();
    const query = new URLSearchParams({
      latitude: '52.5',
      longitude: '-13',
      hourly: 'temperature_2m,cloud_cover,shortwave_radiation,precipitation_probability,pressure_msl',
      timeformat: 'unixtime',
      timezone: 'UTC',
      forecast_days: '3',
    });
    external.bodies.set(`https://api.open-meteo.com/v1/forecast?${query}`, '{"hourly":{}}');
    expect(await new AdvisorOpenMeteoGateway(external).forecast({ lat: 52.5, lon: -13 })).toEqual({ hourly: {} });
    expect(hrefs()).toEqual([`https://api.open-meteo.com/v1/forecast?${query}`]);
  });
});
