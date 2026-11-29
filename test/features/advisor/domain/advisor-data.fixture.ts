import type { AdvisorData } from '@/features/advisor/domain/advisor-data.model';
import type { AdvisorWireData } from '@/features/advisor/domain/advisor.repository.interface';

export const STAMP = Date.parse('2026-11-20T12:00:00Z');
export const HOUR = 3_600_000;

export function makeAdvisorData(overrides: Partial<AdvisorData> = {}): AdvisorData {
  return {
    prices: [],
    pv: [],
    hours: [],
    zone: 'UTC',
    place: null,
    updatedAt: STAMP,
    notes: [],
    currency: 'EUR',
    weatherChange: null,
    ...overrides,
  };
}

export function makeWireData(overrides: Partial<AdvisorWireData> = {}): AdvisorWireData {
  return {
    zone: 'UTC',
    place: null,
    prices: [],
    pv: [],
    hours: [],
    currency: null,
    notes: [],
    updatedAt: null,
    ...overrides,
  };
}

/** An aWATTar answer with one hour at `eurPerMwh`. */
export const awattarAnswer = (eurPerMwh: number, start = STAMP) => ({
  data: [
    {
      start_timestamp: start,
      end_timestamp: start + HOUR,
      marketprice: eurPerMwh,
      unit: 'Eur/MWh',
    },
  ],
});

/** An Open-Meteo answer with one hour starting at STAMP. */
export const openMeteoAnswer = () => ({
  hourly: {
    time: [STAMP / 1000],
    temperature_2m: [12],
    cloud_cover: [20],
    shortwave_radiation: [400],
    precipitation_probability: [10],
    pressure_msl: [1010],
  },
});

/** An ENTSO-E price document with one hour at `eurPerMwh`. */
export const entsoeXml = (eurPerMwh: number) =>
  `<Publication_MarketDocument><TimeSeries><currency_Unit.name>EUR</currency_Unit.name><price_Measure_Unit.name>MWH</price_Measure_Unit.name><curveType>A01</curveType><Period><timeInterval><start>2026-11-20T12:00Z</start><end>2026-11-20T13:00Z</end></timeInterval><resolution>PT60M</resolution><Point><position>1</position><price.amount>${eurPerMwh}</price.amount></Point></Period></TimeSeries></Publication_MarketDocument>`;
