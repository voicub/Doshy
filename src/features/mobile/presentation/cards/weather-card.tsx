'use client';
import {
  DropIcon,
  EyeIcon,
  GaugeIcon,
  SunDimIcon,
  UmbrellaIcon,
  WindIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  cardEntities,
  compass,
  dayLabel,
  domainOf,
  forecastDate,
  isGone,
  nameOf,
  rangeBar,
  shortNumber,
  uvWords,
  weatherMood,
  weatherWords,
} from '@/features/mobile/domain/mobile-view.utils';
import type { ForecastRow, ForecastType } from '@/features/weather/domain/weather-forecast.model';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Tween } from '@/features/mobile/presentation/reveal';
import { Empty } from '@/features/mobile/presentation/tile';
import { useForecast } from '@/features/mobile/application/use-forecast';
import { useNowTick } from '@/features/mobile/application/use-now-tick';
import WeatherBackdrop from '@/features/mobile/presentation/weather-backdrop';
import { weatherIcon } from '@/features/mobile/domain/weather-icons.utils';
import WeatherOrb from '@/features/mobile/presentation/cards/weather-orb';
import WeatherWeek from '@/features/mobile/presentation/cards/weather-week';

const HOURS = 12;

type Detail = {
  key: string;
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  Glyph: Icon;
};

/** The measured details, only those this weather source reports. */
function details(st: HAState, chance: number | null): Detail[] {
  const a = st.attributes;
  const out: Detail[] = [];
  if (a.wind_speed !== undefined)
    out.push({
      key: 'wind',
      label: 'Wind',
      value: shortNumber(a.wind_speed) ?? '',
      unit: a.wind_speed_unit ?? 'km/h',
      sub:
        [
          a.wind_bearing !== undefined ? compass(a.wind_bearing) : '',
          a.wind_gust_speed !== undefined ? `gusts ${shortNumber(a.wind_gust_speed)}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
      Glyph: WindIcon,
    });
  if (a.humidity !== undefined)
    out.push({
      key: 'hum',
      label: 'Humidity',
      value: shortNumber(a.humidity) ?? '',
      unit: '%',
      sub: a.dew_point !== undefined ? `dew point ${shortNumber(a.dew_point)}°` : undefined,
      Glyph: DropIcon,
    });
  if (a.pressure !== undefined)
    out.push({
      key: 'pres',
      label: 'Pressure',
      value: shortNumber(a.pressure) ?? '',
      unit: a.pressure_unit ?? 'hPa',
      Glyph: GaugeIcon,
    });
  if (a.uv_index !== undefined)
    out.push({
      key: 'uv',
      label: 'UV index',
      value: shortNumber(a.uv_index) ?? '',
      sub: uvWords(a.uv_index),
      Glyph: SunDimIcon,
    });
  if (a.visibility !== undefined)
    out.push({
      key: 'vis',
      label: 'Visibility',
      value: shortNumber(a.visibility) ?? '',
      unit: a.visibility_unit ?? 'km',
      Glyph: EyeIcon,
    });
  if (chance !== null)
    out.push({
      key: 'rain',
      label: 'Rain today',
      value: String(Math.round(chance)),
      unit: '%',
      Glyph: UmbrellaIcon,
    });
  return out;
}

function Hourly({ rows, unit, now }: { rows: ForecastRow[]; unit: string; now: number }) {
  const next = rows.filter((r) => forecastDate(r.time).getTime() > now - 1_800_000).slice(0, HOURS);
  if (!next.length) return null;
  return (
    <ol className="mvw-hours" aria-label="Next hours">
      {next.map((r) => {
        const G = weatherIcon(r.condition);
        return (
          <li key={r.time}>
            <span>{forecastDate(r.time).toLocaleTimeString([], { hour: 'numeric' })}</span>
            <G size={24} weight="duotone" aria-hidden />
            <b>{r.temperature !== null ? `${Math.round(r.temperature)}°` : '-'}</b>
            <small>
              {r.precipitationProbability ? `${Math.round(r.precipitationProbability)}%` : ''}
            </small>
          </li>
        );
      })}
      <li className="mvw-unit" aria-hidden>
        {unit}
      </li>
    </ol>
  );
}

function Daily({ rows, days, now }: { rows: ForecastRow[]; days: number; now: number }) {
  const list = rows.slice(0, days);
  if (!list.length) return null;
  const temps = list
    .flatMap((r) => [r.templow, r.temperature])
    .filter((t): t is number => t !== null);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  return (
    <ul className="mvw-days" aria-label="Next days">
      {list.map((r) => {
        const G = weatherIcon(r.condition);
        const bar = rangeBar(r.templow, r.temperature, min, max);
        return (
          <li key={r.time}>
            <span className="mvw-day">{dayLabel(r.time, new Date(now))}</span>
            <G size={22} weight="duotone" aria-hidden />
            <small className="mvw-pop">
              {r.precipitationProbability ? `${Math.round(r.precipitationProbability)}%` : ''}
            </small>
            <span className="mvw-lo">{r.templow !== null ? `${Math.round(r.templow)}°` : ''}</span>
            <span className="mvw-range" aria-hidden>
              <i style={{ left: `${bar.left}%`, width: `${bar.width}%` }} />
            </span>
            <b className="mvw-hi">
              {r.temperature !== null ? `${Math.round(r.temperature)}°` : ''}
            </b>
          </li>
        );
      })}
    </ul>
  );
}

const degrees = (n: number): string => `${shortNumber(n)}°`;

/** Weather as a hero: the sky behind it, a big temperature, what it feels like, measured details, the next hours and days. Forecasts come from /api/ha/weather. */
export default function WeatherCard({ card }: CardProps) {
  const { home } = useMobile();
  const now = useNowTick();
  const id = cardEntities(card, home)[0];
  const st = id ? home.states[id] : undefined;
  const variant = cardOption(card, 'variant');
  const compact = variant === 'compact';
  const orb = variant === 'orb';
  const week = variant === 'week';
  const full = !compact && !orb && !week;
  const kind = compact ? 'none' : full ? String(cardOption(card, 'forecast') ?? 'daily') : 'daily';
  const wantDaily = kind === 'daily' || kind === 'both';
  const wantHourly = full && (kind === 'hourly' || kind === 'both');
  const days = Math.max(3, Math.min(7, Number(cardOption(card, 'days')) || 5));
  const daily = useForecast(id, wantDaily ? ('daily' satisfies ForecastType) : null);
  const hourly = useForecast(id, wantHourly ? ('hourly' satisfies ForecastType) : null);
  if (!id || domainOf(id) !== 'weather')
    return <Empty>No weather source found in Home Assistant.</Empty>;
  if (!st || isGone(st)) return <Empty>{nameOf(id, home.states)} is not reporting.</Empty>;
  const a = st.attributes;
  const night = home.states['sun.sun']?.state === 'below_horizon';
  const mood = weatherMood(st.state, night);
  const Glyph = weatherIcon(night && st.state === 'sunny' ? 'clear-night' : st.state);
  const unit = a.temperature_unit ?? '°C';
  const note = [wantDaily && daily.note, wantHourly && hourly.note].find(Boolean);
  const temp =
    a.temperature !== undefined ? <Tween value={a.temperature} format={degrees} /> : 'n/a';
  const feels =
    a.apparent_temperature !== undefined
      ? `feels like ${shortNumber(a.apparent_temperature)}°`
      : undefined;
  const noteP = note && <p className="mv-empty">{note}</p>;
  const body: ReactNode = orb ? (
    <>
      <WeatherOrb
        mood={mood}
        Glyph={Glyph}
        temp={temp}
        condition={weatherWords(st.state)}
        feels={feels}
        attributes={a}
      />
      {noteP}
    </>
  ) : (
    <>
      <div className="mvw-now">
        <Glyph className="mvw-glyph" size={64} weight="duotone" aria-hidden />
        <div>
          <p
            className="mvw-temp"
            aria-label={
              a.temperature !== undefined
                ? `${shortNumber(a.temperature)} ${unit}`
                : 'No temperature'
            }
          >
            {temp}
          </p>
          <p className="mvw-cond">
            {weatherWords(st.state)}
            {a.apparent_temperature !== undefined && (
              <span> · feels like {shortNumber(a.apparent_temperature)}°</span>
            )}
          </p>
        </div>
      </div>
      {full && cardOption(card, 'detail') !== false && (
        <ul className="mvw-tiles" aria-label="Details">
          {details(st, daily.rows[0]?.precipitationProbability ?? null).map((d) => (
            <li key={d.key}>
              <d.Glyph size={18} aria-hidden />
              <span>{d.label}</span>
              <b>
                {d.value}
                {d.unit && <em>{d.unit}</em>}
              </b>
              {d.sub && <small>{d.sub}</small>}
            </li>
          ))}
        </ul>
      )}
      {wantHourly && <Hourly rows={hourly.rows} unit={hourly.unit} now={now} />}
      {wantDaily && full && <Daily rows={daily.rows} days={days} now={now} />}
      {week && <WeatherWeek rows={daily.rows} now={now} />}
      {noteP}
    </>
  );
  return (
    <div className="mvw" data-mood={mood} data-compact={compact ? '1' : undefined}>
      <WeatherBackdrop mood={mood} />
      <div className="mvw-body">{body}</div>
    </div>
  );
}
