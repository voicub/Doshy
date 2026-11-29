'use client';
import type { CSSProperties } from 'react';
import { ARC_SWEEP, arcPath, fraction, zoneOf } from '@/features/mobile/domain/charts.utils';
import { ZONE_COLORS, type ZoneSet } from '@/core/utils/chart-colors.utils';
import { decimalsOf } from '@/features/mobile/domain/mobile-motion.utils';
import { shortNumber, withUnit } from '@/features/mobile/domain/mobile-view.utils';
import { Tween } from '@/features/mobile/presentation/reveal';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import Ring, { useGrown } from './ring';
import './mobile-charts.css';

export type GaugeStyle = 'arc' | 'ring' | 'bar';
/** `showName` off when the card already has a title: the name then only speaks to screen readers. */
type Props = {
  value: number | null;
  min: number;
  max: number;
  unit?: string;
  name: string;
  look: GaugeStyle;
  zones: ZoneSet;
  lo: number;
  hi: number;
  showName?: boolean;
};

const CX = 50;
const CY = 54;
const R = 40;
const STROKE = 9;
const SWEEP = ARC_SWEEP.end - ARC_SWEEP.start;
const bound = (n: number) => shortNumber(n) ?? String(n);

/** The reading in words and units; counts up to its value when motion is on. */
function Reading({ value, unit }: { value: number | null; unit?: string }) {
  if (value === null) return <span className="mvr-num">-</span>;
  const digits = decimalsOf(Number(shortNumber(value) ?? value));
  return (
    <Tween
      className="mvr-num"
      value={value}
      intro
      format={(n) => withUnit(n.toFixed(digits), unit)}
    />
  );
}

/** One reading on a dial. Three looks (arc, ring, bar); the zones colour the track softly and the value in full, so "too hot" reads before the number does. */
export default function Gauge({
  value,
  min,
  max,
  unit,
  name,
  look,
  zones,
  lo,
  hi,
  showName = true,
}: Props) {
  const level = useMotionLevel();
  const frac = value === null ? 0 : fraction(value, min, max);
  const color = ZONE_COLORS[zones][zoneOf(frac, lo, hi)];
  const f = useGrown(frac);
  const colors = ZONE_COLORS[zones];
  const label =
    value === null
      ? `${name}: no reading`
      : `${name}: ${withUnit(bound(value), unit)}, between ${bound(min)} and ${bound(max)}`;

  if (look === 'ring') {
    return (
      <div className="mvgauge" role="img" aria-label={label}>
        <Ring frac={frac} color={color} glow size={132}>
          <Reading value={value} unit={unit} />
        </Ring>
        {showName && <p className="mvgauge-name">{name}</p>}
      </div>
    );
  }
  if (look === 'bar') {
    const cuts = [lo, hi, 100];
    return (
      <div className="mvbar" data-mlevel={level} role="img" aria-label={label} style={{ color }}>
        <div className="mvbar-top">
          {showName && <span className="mvgauge-name">{name}</span>}
          <Reading value={value} unit={unit} />
        </div>
        <div className="mvbar-rail">
          {zones !== 'none' && (
            <div className="mvbar-zones">
              {cuts.map((c, i) => (
                <span
                  key={c}
                  style={{ flex: `${c - (cuts[i - 1] ?? 0)} 0 0`, background: colors[i] }}
                />
              ))}
            </div>
          )}
          <div className="mvbar-fill" style={{ '--f': f } as CSSProperties} />
        </div>
        <div className="mvgauge-ends">
          <span>{bound(min)}</span>
          <span>{bound(max)}</span>
        </div>
      </div>
    );
  }
  const track = arcPath(CX, CY, R, ARC_SWEEP.start, ARC_SWEEP.end);
  const seg = (a: number, b: number) =>
    arcPath(CX, CY, R, ARC_SWEEP.start + (SWEEP * a) / 100, ARC_SWEEP.start + (SWEEP * b) / 100);
  const cuts = [0, lo, hi, 100];
  return (
    <div className="mvgauge" role="img" aria-label={label}>
      <div
        className="mvr mvgauge-arc"
        data-mlevel={level}
        style={{ '--mvr-size': '168px' } as CSSProperties}
      >
        <svg viewBox="0 8 100 72" aria-hidden>
          <path className="mvr-track" d={track} strokeWidth={STROKE} />
          {zones !== 'none' &&
            [0, 1, 2].map((i) => (
              <path
                key={i}
                className="mvr-zone"
                d={seg(cuts[i], cuts[i + 1])}
                strokeWidth={STROKE}
                style={{ stroke: colors[i] }}
              />
            ))}
          <path
            className="mvr-value mvr-glow"
            d={track}
            pathLength={1}
            strokeWidth={STROKE}
            style={{ stroke: color, color, strokeDashoffset: 1 - f, opacity: f < 0.004 ? 0 : 1 }}
          />
        </svg>
        <div className="mvr-centre mvgauge-centre">
          <Reading value={value} unit={unit} />
        </div>
      </div>
      <div className="mvgauge-ends mvgauge-arc-ends">
        <span>{bound(min)}</span>
        <span>{bound(max)}</span>
      </div>
      {showName && <p className="mvgauge-name">{name}</p>}
    </div>
  );
}
