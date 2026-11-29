'use client';
import { useId } from 'react';
import type { CSSProperties } from 'react';
import { weekLayout, WEEK_DAYS } from '@/features/mobile/domain/mobile-forecast.utils';
import { dayLabel } from '@/features/mobile/domain/mobile-view.utils';
import { weatherIcon } from '@/features/mobile/domain/weather-icons.utils';
import type { ForecastRow } from '@/features/weather/domain/weather-forecast.model';
import './mobile-weather-orb.css';

const W = 350;
const H = 150;
const PAD_Y = 26;

const deg = (n: number): string => `${Math.round(n)}°`;

/** Seven days as a picture: icon and name on top, a smooth curve through the highs (filled below) and one through the lows, a dot and label per day, the chance of rain along the bottom. */
export default function WeatherWeek({ rows, now }: { rows: ForecastRow[]; now: number }) {
  const gid = `mvk${useId().replace(/\W/g, '')}`;
  const w = weekLayout(rows, W, H, 0, PAD_Y);
  if (!w.days.length) return null;
  const cols = { '--n': w.days.length } as CSSProperties;
  return (
    <div className="mvk" role="group" aria-label="Next days">
      <ul className="mvk-row" style={cols}>
        {w.days.map(({ row }) => {
          const G = weatherIcon(row.condition);
          const day = dayLabel(row.time, new Date(now));
          return (
            <li
              key={row.time}
              aria-label={[
                day,
                row.condition.replace(/-/g, ' '),
                row.temperature !== null ? `high ${deg(row.temperature)}` : '',
                row.templow !== null ? `low ${deg(row.templow)}` : '',
                row.precipitationProbability
                  ? `${Math.round(row.precipitationProbability)}% rain`
                  : '',
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <span>{day}</span>
              <G size={24} weight="duotone" aria-hidden />
            </li>
          );
        })}
      </ul>
      <svg className="mvk-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden focusable="false">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="mvk-g0" />
            <stop offset="1" className="mvk-g1" />
          </linearGradient>
        </defs>
        <path className="mvk-area" d={w.hiArea} fill={`url(#${gid})`} />
        <path className="mvk-line mvk-lo" d={w.loPath} pathLength={1} />
        <path className="mvk-line mvk-hi" d={w.hiPath} pathLength={1} />
        {w.days.map(({ row, hi, lo }) => (
          <g key={row.time}>
            {lo && (
              <>
                <circle className="mvk-dot mvk-dlo" cx={lo.x} cy={lo.y} r={3.5} />
                <text className="mvk-lab mvk-tlo" x={lo.x} y={lo.y + 17} textAnchor="middle">
                  {deg(row.templow ?? 0)}
                </text>
              </>
            )}
            {hi && (
              <>
                <circle className="mvk-dot" cx={hi.x} cy={hi.y} r={4.5} />
                <text className="mvk-lab" x={hi.x} y={hi.y - 10} textAnchor="middle">
                  {deg(row.temperature ?? 0)}
                </text>
              </>
            )}
          </g>
        ))}
      </svg>
      <ul className="mvk-row mvk-rain" style={cols} aria-hidden>
        {w.days.map(({ row }) => {
          const p = Math.max(0, Math.min(100, row.precipitationProbability ?? 0));
          return (
            <li key={row.time}>
              <span className="mvk-track">
                <i style={{ transform: `scaleX(${p / 100})` }} />
              </span>
              <small>{p ? `${Math.round(p)}%` : '\u00a0'}</small>
            </li>
          );
        })}
      </ul>
      {w.days.length < WEEK_DAYS && (
        <p className="mv-empty">This weather source gives {w.days.length} days, not 7.</p>
      )}
    </div>
  );
}
