'use client';
import { DropIcon, SunDimIcon, WindIcon, type Icon } from '@phosphor-icons/react';
import type { CSSProperties, ReactNode } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { orbPalette } from '@/features/mobile/domain/mobile-forecast.utils';
import { shortNumber, uvWords, type Mood } from '@/features/mobile/domain/mobile-view.utils';
import './mobile-weather-orb.css';

type Chip = { key: string; label: string; Glyph: Icon };

/** The three key details, only those the source reports. */
function chips(a: HAState['attributes']): Chip[] {
  const out: Chip[] = [];
  if (a.humidity !== undefined)
    out.push({ key: 'hum', label: `${shortNumber(a.humidity)}% humidity`, Glyph: DropIcon });
  if (a.wind_speed !== undefined)
    out.push({
      key: 'wind',
      label: `${shortNumber(a.wind_speed)} ${a.wind_speed_unit ?? 'km/h'} wind`,
      Glyph: WindIcon,
    });
  if (a.uv_index !== undefined)
    out.push({
      key: 'uv',
      label: `UV ${shortNumber(a.uv_index)}, ${uvWords(a.uv_index)}`,
      Glyph: SunDimIcon,
    });
  return out;
}

type Props = {
  mood: Mood;
  Glyph: Icon;
  temp: ReactNode;
  condition: string;
  feels?: string;
  attributes: HAState['attributes'];
};

/** A big glowing orb in the colour of the sky holding the weather glyph and the temperature, with the condition, what it feels like and three small details under it. */
export default function WeatherOrb({ mood, Glyph, temp, condition, feels, attributes }: Props) {
  const c = orbPalette(mood);
  const vars = {
    '--orb-hi': c.hi,
    '--orb-mid': c.mid,
    '--orb-lo': c.lo,
    '--orb-glow': c.glow,
  } as CSSProperties;
  return (
    <div className="mvo" style={vars}>
      <div className="mvo-orb">
        <i className="mvo-halo" aria-hidden />
        <i className="mvo-shine" aria-hidden />
        <Glyph className="mvo-glyph" size={44} weight="duotone" aria-hidden />
        <p className="mvo-temp">{temp}</p>
      </div>
      <p className="mvo-cond">
        {condition}
        {feels && <span> · {feels}</span>}
      </p>
      <ul className="mvo-chips" aria-label="Details">
        {chips(attributes).map((d) => (
          <li key={d.key}>
            <d.Glyph size={16} aria-hidden />
            {d.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
