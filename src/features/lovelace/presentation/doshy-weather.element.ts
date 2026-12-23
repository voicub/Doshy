import { WEATHER_SPEC } from '@/features/lovelace/domain/doshy-weather.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  forecastSupport,
  legacyForecast,
  windowFrom,
  type ForecastEntry,
  type ForecastType,
} from '@/features/lovelace/domain/lovelace-media-forecast.utils';
import { ForecastFeed } from '@/features/lovelace/domain/lovelace-media-forecast-feed.utils';
import {
  conditionsOf,
  isNight,
  sceneOf,
} from '@/features/lovelace/domain/lovelace-media-weather.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { SLIDER_CSS } from '@/features/lovelace/presentation/media-slider-styles.constants';
import { WEATHER_CSS } from '@/features/lovelace/presentation/weather-styles.constants';
import {
  weatherHtml,
  type WeatherModel,
} from '@/features/lovelace/presentation/weather-view.utils';

type WeatherConfig = CardConfig & {
  layout?: WeatherModel['layout'];
  forecast_type?: 'daily' | 'twice_daily';
  days?: number;
  hours?: number;
  sun_entity?: string;
};

const WIDE_FROM = 560;
const DEFAULT_DAYS = 7;
const DEFAULT_HOURS = 24;
const DEFAULT_SUN = 'sun.sun';

class DoshyWeather extends DoshyBase<WeatherConfig> {
  static override spec = WEATHER_SPEC;

  /** one `weather/subscribe_forecast` per type in use, ended when the card leaves the page */
  private readonly feed = new ForecastFeed(() => this.requestPaint());

  protected override extraCss(): string {
    return SLIDER_CSS + WEATHER_CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), this.cfg.sun_entity ?? DEFAULT_SUN];
  }

  protected override onConfig(): void {
    this.feed.stop();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.feed.stop();
  }

  /** Not named layout: Home Assistant assigns a string to a card element's own `layout` property, which would replace a method of that name. */
  private weatherLayout(): WeatherModel['layout'] {
    const l = this.cfg.layout;
    return l === 'orb' || l === 'compact' || l === 'forecast' ? l : 'full';
  }

  /** The forecast types this layout draws, that the entity supports. */
  private neededTypes(support: Record<ForecastType, boolean>): {
    day: ForecastType | null;
    hourly: boolean;
  } {
    const layout = this.weatherLayout();
    const dayType: ForecastType =
      this.cfg.forecast_type === 'twice_daily' ? 'twice_daily' : 'daily';
    const wantDay =
      layout === 'compact' ||
      ((layout === 'forecast' || layout === 'full') && this.cfg.show_forecast !== false);
    const wantHourly =
      (layout === 'forecast' || layout === 'full') && this.cfg.show_hourly !== false;
    return {
      day: wantDay && support[dayType] ? dayType : null,
      hourly: wantHourly && support.hourly,
    };
  }

  protected override afterPaint(): void {
    const hass = this.hass;
    const st = hass?.states[this.cfg.entity ?? ''];
    const need = this.neededTypes(forecastSupport(st));
    const types: ForecastType[] = [
      ...(need.day ? [need.day] : []),
      ...(need.hourly ? (['hourly'] as const) : []),
    ];
    this.feed.sync(hass?.connection, st ? this.cfg.entity : undefined, types);
  }

  private model(ctx: CardContext, view: View): WeatherModel | null {
    const st = ctx.st();
    const hass = this.hass;
    if (!st || !hass) return null;
    const now = Date.now();
    const tempUnit = hass.config?.unit_system?.temperature ?? '°C';
    const c = conditionsOf(st, tempUnit);
    const need = this.neededTypes(forecastSupport(st));
    const dayType: ForecastType =
      this.cfg.forecast_type === 'twice_daily' ? 'twice_daily' : 'daily';
    const live = need.day ? this.feed.entries(need.day) : null;
    const legacy: ForecastEntry[] = legacyForecast(st);
    const dayEntries = live && live.length ? live : legacy;
    const days = windowFrom(
      dayEntries,
      now,
      this.cfg.days ?? DEFAULT_DAYS,
      live && live.length ? dayType : 'daily',
    );
    const hourly = need.hourly ? this.feed.entries('hourly') : null;
    const hours = hourly ? windowFrom(hourly, now, this.cfg.hours ?? DEFAULT_HOURS, 'hourly') : [];
    const night = isNight(ctx.st(this.cfg.sun_entity ?? DEFAULT_SUN), now);
    const tf = hass.locale?.time_format;
    const precipUnit =
      typeof st.attributes.precipitation_unit === 'string'
        ? st.attributes.precipitation_unit
        : 'mm';
    return {
      id: this.cfg.entity ?? '',
      layout: this.weatherLayout(),
      wide: (view.width || this.clientWidth) >= WIDE_FROM,
      width: view.width || this.clientWidth,
      scene: sceneOf(st.state, night),
      c,
      tempUnit,
      precipUnit,
      locale: hass.locale?.language ?? hass.language,
      hour12: tf === '12' ? true : tf === '24' ? false : undefined,
      now,
      days,
      hours,
      dayType: live && live.length ? dayType : 'daily',
      loading:
        (!!need.day && live === null && !legacy.length && !this.feed.hasFailed(need.day)) ||
        (need.hourly && hourly === null && !this.feed.hasFailed('hourly')),
    };
  }

  protected override content(ctx: CardContext, view: View): string {
    const m = this.model(ctx, view);
    const id = this.cfg.entity ?? '';
    if (!m)
      return `<div class="dc-empty">${esc(id ? `${id} was not found in Home Assistant.` : 'Choose a weather entity.')}</div>`;
    return weatherHtml(ctx, this.cfg, m);
  }
}

defineCard(DoshyWeather);
