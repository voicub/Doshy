import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { HaHome, IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { isRecord } from '@/core/utils/guards.utils';
import type { AdvisorData, AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import type { IAdvisorAwattarGateway } from '@/features/advisor/domain/advisor-awattar.gateway.interface';
import type { IAdvisorDataUseCase } from '@/features/advisor/domain/advisor-data.usecase.interface';
import type { IAdvisorEntsoeGateway } from '@/features/advisor/domain/advisor-entsoe.gateway.interface';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';
import { parseEntsoe, parseAwattar } from '@/features/advisor/domain/advisor-feeds.utils';
import {
  parseOpenMeteo,
  parseWeatherForecast,
  pvFromDailyTotal,
  pvFromForecast,
  pvFromPeriods,
  type HourPoint,
  type PvSlot,
} from '@/features/advisor/domain/advisor-forecast.utils';
import type { IAdvisorHomeGateway } from '@/features/advisor/domain/advisor-home.gateway.interface';
import type { IAdvisorOpenMeteoGateway } from '@/features/advisor/domain/advisor-open-meteo.gateway.interface';
import { entityPrices, tariffSlots, type PriceSlot } from '@/features/advisor/domain/advisor-prices.utils';
import { advisorQueryPlace } from '@/features/advisor/domain/advisor-query.utils';
import type { IAdvisorSettingsRepository } from '@/features/advisor/domain/advisor-settings.repository.interface';
import type { AdvisorSettings } from '@/features/advisor/domain/advisor-settings.utils';
import { dayStart, validZone } from '@/features/advisor/domain/advisor-time.utils';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';

type Attrs = Record<string, unknown>;
/** What one load knows while it composes its answer. */
type Run = {
  settings: AdvisorSettings;
  home: HaHome | null;
  stamp: number;
  zone: string;
  states: Record<string, unknown>[];
  notes: string[];
  attrs: (entity: string) => Attrs;
};

const inRange = (place: Attrs): place is { latitude: number; longitude: number } =>
  typeof place.latitude === 'number' && Number.isFinite(place.latitude) && Math.abs(place.latitude) <= 90 &&
  typeof place.longitude === 'number' && Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180;

@injectable()
export class AdvisorDataUseCase implements IAdvisorDataUseCase {
  constructor(
    @inject(ADVISOR_TYPES.SettingsRepository) private readonly settings: IAdvisorSettingsRepository,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(ADVISOR_TYPES.ExternalFetch) private readonly external: IAdvisorExternalFetch,
    @inject(ADVISOR_TYPES.AwattarGateway) private readonly awattar: IAdvisorAwattarGateway,
    @inject(ADVISOR_TYPES.EntsoeGateway) private readonly entsoe: IAdvisorEntsoeGateway,
    @inject(ADVISOR_TYPES.OpenMeteoGateway) private readonly openMeteo: IAdvisorOpenMeteoGateway,
    @inject(ADVISOR_TYPES.HomeGateway) private readonly homeGateway: IAdvisorHomeGateway,
  ) {}

  async load(req: Request, scope: DbScope): Promise<AdvisorData> {
    const { settings } = this.settings.read(scope);
    const home = this.homeOf(req);
    const token = this.settings.token(scope);
    const queryPlace = advisorQueryPlace(new URL(req.url).searchParams);
    const run: Run = { settings, home, stamp: this.now(), zone: 'UTC', states: [], notes: [], attrs: () => ({}) };
    await this.readHome(run);
    const place = queryPlace ?? this.placeOf(run);
    const { prices, currency } = await this.prices(run, token);
    let hours = await this.weatherHours(run);
    const solarHours = await this.openMeteoHours(run, place, hours);
    if (this.usesOpenMeteoWeather(settings, hours)) hours = solarHours;
    const pv = this.pv(run, place, solarHours);
    if (settings.solar.source !== 'none' && !pv.length) run.notes.push('No usable solar forecast is available.');
    if (settings.weather.source !== 'none' && !hours.length) run.notes.push('No usable weather forecast is available.');
    return { prices, pv, hours, zone: run.zone, place, updatedAt: run.stamp, notes: run.notes, currency, weatherChange: null };
  }

  /** The clock; a test overrides it. */
  protected now(): number {
    return Date.now();
  }

  /** The request's home. A server without a built-in home is not an error here: its reads fail into notes, as they always have. */
  private homeOf(req: Request): HaHome | null {
    try {
      return this.ha.resolve(req);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      return null;
    }
  }

  private async readHome(run: Run): Promise<void> {
    try {
      const config = await this.ask(run, (h) => this.homeGateway.config(h));
      if (isRecord(config)) run.zone = validZone(config.time_zone) ?? run.zone;
    } catch {
      run.notes.push('Home time zone unavailable; using UTC.');
    }
    try {
      const raw = await this.ask(run, (h) => this.homeGateway.states(h));
      if (Array.isArray(raw)) run.states = raw.filter(isRecord);
    } catch {
      run.notes.push('Home Assistant states unavailable.');
    }
    const { states } = run;
    run.attrs = (entity) => {
      const state = states.find((s) => s.entity_id === entity);
      return state && isRecord(state.attributes) ? state.attributes : {};
    };
  }

  private ask<T>(run: Run, read: (home: HaHome) => Promise<T>): Promise<T> {
    return run.home ? read(run.home) : Promise.reject(new Error('Home Assistant is not configured'));
  }

  /** The place: Home Assistant's zone.home, else the one in the settings. */
  private placeOf(run: Run): AdvisorPlace | null {
    const home = run.attrs('zone.home');
    return inRange(home) ? { lat: home.latitude, lon: home.longitude } : run.settings.place;
  }

  private async prices(run: Run, token: string | null): Promise<{ prices: PriceSlot[]; currency: string }> {
    const { settings, stamp, zone, notes } = run;
    const p = settings.price;
    let prices: PriceSlot[] = [];
    let currency = settings.currency;
    try {
      if (p.source === 'tariff') prices = tariffSlots(p.tariff, stamp, 3, zone);
      if (p.source === 'entity') {
        const result = entityPrices(run.attrs(p.entity), stamp, zone, p.unit);
        prices = result.slots;
        currency = result.currency ?? currency;
      }
      if (p.source === 'awattar-at' || p.source === 'awattar-de') {
        prices = parseAwattar(await this.awattar.market(p.source === 'awattar-at' ? 'at' : 'de'), p);
        currency = 'EUR';
      }
      if (p.source === 'entsoe') {
        if (!token) throw new Error('Token required');
        const xml = await this.entsoe.dayAhead(token, p.zone, dayStart(stamp, zone), stamp + 72 * 3_600_000);
        const parsed = parseEntsoe(xml, p);
        if (!parsed) throw new Error('Invalid prices');
        prices = parsed.slots;
        currency = parsed.currency ?? currency;
        // Upstream text is not exposed: an error response can echo its request token.
        if (parsed.note) notes.push('ENTSO-E has no published prices for this period.');
      }
      if (p.source !== 'none' && !prices.length) notes.push('No usable electricity price slots are available.');
    } catch {
      notes.push(p.source === 'entsoe' && !token ? 'Save an ENTSO-E token to read prices.' : 'Electricity price source unavailable; other sources remain usable.');
    }
    return { prices, currency };
  }

  /** Hours from the weather entity's own forecast, or from the read only forecast service when the entity has none and the server is in production. */
  private async weatherHours(run: Run): Promise<HourPoint[]> {
    const { settings, states, zone } = run;
    if (settings.weather.source !== 'entity' && settings.weather.source !== 'auto') return [];
    const entity =
      settings.weather.entity ||
      String(states.find((s) => typeof s.entity_id === 'string' && s.entity_id.startsWith('weather.'))?.entity_id ?? '');
    try {
      const attrs = run.attrs(entity);
      let list: unknown = attrs.forecast;
      if (!Array.isArray(list) && entity && this.forecastService()) {
        const raw = await this.ask(run, (h) => this.homeGateway.forecasts(h, entity));
        const response = isRecord(raw) && isRecord(raw.service_response) ? raw.service_response : raw;
        const entry = isRecord(response) ? response[entity] : null;
        list = isRecord(entry) ? entry.forecast : null;
      }
      return parseWeatherForecast(list, zone, attrs.temperature_unit === '°F')?.hours ?? [];
    } catch {
      run.notes.push('Home Assistant weather forecast unavailable.');
      return [];
    }
  }

  /** The service call is only made on a production server. */
  protected forecastService(): boolean {
    return process.env.NODE_ENV === 'production';
  }

  private usesOpenMeteoWeather(settings: AdvisorSettings, hours: HourPoint[]): boolean {
    return settings.weather.source === 'openmeteo' || (settings.weather.source === 'auto' && !hours.length);
  }

  /** The Open-Meteo hours, read when the weather or the solar source needs them. */
  private async openMeteoHours(run: Run, place: AdvisorPlace | null, hours: HourPoint[]): Promise<HourPoint[]> {
    const { settings, notes } = run;
    const needed = this.usesOpenMeteoWeather(settings, hours) || settings.solar.source === 'openmeteo' || settings.solar.source === 'auto';
    if (!needed) return [];
    if (!place) {
      notes.push('Set a home location to use Open-Meteo forecasts.');
      return [];
    }
    try {
      const solarHours = parseOpenMeteo(await this.openMeteo.forecast(place))?.hours ?? [];
      if (!solarHours.length) notes.push('Open-Meteo returned no usable forecast hours.');
      return solarHours;
    } catch {
      notes.push(this.external.enabled() ? 'Open-Meteo forecast unavailable.' : 'External forecasts are switched off (DOSHY_EXTERNAL_DATA=0).');
      return [];
    }
  }

  /** Solar power from the plant's own periods, its daily total, or the Open-Meteo radiation. */
  private pv(run: Run, place: AdvisorPlace | null, solarHours: HourPoint[]): PvSlot[] {
    const { settings, states, zone, stamp } = run;
    const source = settings.solar.source;
    let pv: PvSlot[] = [];
    if (source === 'entity' || source === 'auto') {
      const entity =
        settings.solar.entity ||
        String(
          states.find((s) => {
            const a = isRecord(s.attributes) ? s.attributes : {};
            return Array.isArray(a.detailedHourly) || Array.isArray(a.detailedForecast);
          })?.entity_id ?? '',
        );
      const a = run.attrs(entity);
      pv = pvFromPeriods(a.detailedHourly ?? a.detailedForecast, zone);
      if (!pv.length && place) {
        const total = Number(states.find((s) => s.entity_id === entity)?.state);
        if (Number.isFinite(total))
          pv = pvFromDailyTotal(total, typeof a.unit_of_measurement === 'string' ? a.unit_of_measurement : undefined, dayStart(stamp, zone), zone, place.lat, place.lon);
      }
    }
    if (!pv.length && place && (source === 'openmeteo' || source === 'auto')) pv = pvFromForecast(solarHours, settings.solar.pv, place.lat, place.lon);
    return pv;
  }
}
