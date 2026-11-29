'use client';
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  MAX_DRAW_POINTS,
  axisTicks,
  sameUnit,
  alignOnGrid,
  areaPath,
  bandPath,
  downsample,
  linePath,
  linearScale,
  nearestIndex,
  niceTicks,
  stackLayers,
  stepPath,
  timeGrid,
  valueAt,
  yDomain,
  type Pt,
  type Scale,
} from '@/features/mobile/domain/charts.utils';
import { shortNumber, withUnit } from '@/features/mobile/domain/mobile-view.utils';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import { XAxis, YAxis } from './axis';
import Bars, { barsPath } from './bars';
import ScrubTip, { type ScrubRow } from './scrub';
import { useWidth } from '@/features/mobile/application/use-width';
import './mobile-charts.css';
import './mobile-charts-polish.css';

export type ChartKind = 'line' | 'area' | 'bars' | 'steps';
export type ChartLine = {
  id: string;
  name: string;
  unit: string;
  color: string;
  t: number[];
  v: number[];
  binary: boolean;
};

type Props = {
  lines: ChartLine[];
  kind: ChartKind;
  smooth: boolean;
  /** layers added up; only when every line shares one unit */
  stack: boolean;
  from: number;
  to: number;
  height?: number;
  /** the sentence a screen reader gets for the whole chart */
  summary: string;
  /** ids of lines the viewer switched off in the legend */
  hidden?: ReadonlySet<string>;
  /** a soft glow on the lines (drawn only when the card's motion level is calm or full) */
  glow?: boolean;
};

const PAD = { top: 8, bottom: 20, left: 38 };
const RIGHT = 8;
const RIGHT_AXIS = 38;
const TOUCH_HOLD_MS = 2500;
/** The on/off band takes this share of the plot's height when it shares the chart with numbers. */
const BAND = 0.22;

/** The y axis a line belongs to: 0 left, 1 right (another unit), 2 the on/off band. */
const slotOf = (l: ChartLine, unit0: string | undefined): 0 | 1 | 2 =>
  l.binary ? 2 : unit0 !== undefined && sameUnit(l.unit, unit0) ? 0 : 1;

type Drawn = { line: ChartLine; slot: 0 | 1 | 2; pts: Pt[]; steps: boolean };
type Layers = { y0: number[]; y1: number[] }[];
type Model = {
  x: Scale;
  grid: number[];
  layers: Layers | null;
  scales: { ticks: number[]; y: Scale }[];
  yFor: (s: 0 | 1 | 2) => Scale;
  drawn: Drawn[];
  snap: number[];
  base: number;
};

/**
 * The chart: line, area, bars or steps for one to six series over one time range. Hand-written SVG; at most 120 points per series. Hover, touch or the arrow keys
 * scrub through time and show every value at that moment. Series with another unit get a right-hand axis; on/off sensors draw as a band at the bottom.
 */
export default function Chart({
  lines,
  kind,
  smooth,
  stack,
  from,
  to,
  height = 168,
  summary,
  hidden,
  glow = true,
}: Props) {
  const [box, width] = useWidth<HTMLDivElement>();
  const level = useMotionLevel();
  const uid = useId().replace(/:/g, '');
  const [scrub, setScrub] = useState<number | null>(null);
  const hold = useRef(0);

  const visible = useMemo(() => lines.filter((l) => !hidden?.has(l.id)), [lines, hidden]);
  const unit0 = lines.find((l) => !l.binary)?.unit;
  const hasRight = visible.some((l) => slotOf(l, unit0) === 1);
  const hasNumbers = visible.some((l) => !l.binary);
  const stacked =
    stack &&
    visible.length > 1 &&
    visible.every((l) => !l.binary && sameUnit(l.unit, visible[0].unit));
  const plotL = PAD.left;
  const plotR = width - (hasRight ? RIGHT_AXIS : RIGHT);
  const plotT = PAD.top;
  const plotB = height - PAD.bottom;

  const model = useMemo<Model | null>(() => {
    if (width < 80) return null;
    const x: Scale = linearScale(from, to, plotL, plotR);
    const gridded = kind === 'bars' || stacked;
    const n = kind === 'bars' ? Math.max(12, Math.min(48, Math.floor((plotR - plotL) / 9))) : 60;
    const grid = gridded ? timeGrid(from, to, n) : [];
    const cols = gridded ? alignOnGrid(visible, grid, 'linear') : [];
    const layers = stacked ? stackLayers(cols) : null;
    const zero = kind === 'bars' || stacked; // an area is filled down to the plot floor whatever the data
    const values: Record<0 | 1 | 2, number[]> = { 0: [], 1: [], 2: [0, 1] };
    visible.forEach((l, i) => {
      const s = slotOf(l, unit0);
      if (s === 2) return;
      if (layers) values[s].push(...layers[i].y1);
      else values[s].push(...(gridded ? cols[i] : l.v));
    });
    const scales = ([0, 1] as const).map((s) => {
      const [lo, hi] = yDomain(values[s], zero);
      const nice = niceTicks(lo, hi, 3);
      return { ticks: nice.ticks, y: linearScale(nice.lo, nice.hi, plotB, plotT) };
    });
    const bandTop = hasNumbers ? plotB - (plotB - plotT) * BAND : plotT;
    const bandY = linearScale(0, 1, plotB, bandTop);
    const yFor = (s: 0 | 1 | 2): Scale => (s === 2 ? bandY : scales[s].y);
    const drawn: Drawn[] = visible.map((line, i) => {
      const slot = slotOf(line, unit0);
      const steps = kind === 'steps' || line.binary;
      const raw: Pt[] = gridded
        ? grid.map((g, k) => ({ x: g, y: layers ? layers[i].y1[k] : cols[i][k] }))
        : downsample(line.t, line.v, MAX_DRAW_POINTS);
      return { line, slot, steps, pts: raw.map((p) => ({ x: x(p.x), y: yFor(slot)(p.y) })) };
    });
    const snap = gridded
      ? grid
      : downsample(visible[0]?.t ?? [], visible[0]?.v ?? [], MAX_DRAW_POINTS).map((p) => p.x);
    return { x, grid, layers, scales, yFor, drawn, snap, base: plotB };
  }, [width, from, to, kind, stacked, visible, unit0, hasNumbers, plotL, plotR, plotT, plotB]);

  const move = (e: PointerEvent<SVGRectElement>) => {
    if (!model?.snap.length) return;
    clearTimeout(hold.current);
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left + plotL;
    setScrub(model.snap[nearestIndex(model.snap, model.x.invert(px))]);
  };
  const lift = (e: PointerEvent<SVGRectElement>) => {
    if (e.pointerType !== 'touch') return;
    clearTimeout(hold.current);
    hold.current = window.setTimeout(() => setScrub(null), TOUCH_HOLD_MS);
  };
  const key = (e: KeyboardEvent) => {
    const snap = model?.snap;
    if (!snap?.length) return;
    const at = scrub === null ? -1 : nearestIndex(snap, scrub);
    const go = (i: number) => {
      e.preventDefault();
      setScrub(snap[Math.max(0, Math.min(snap.length - 1, i))]);
    };
    if (e.key === 'ArrowLeft') go(at < 0 ? snap.length - 1 : at - 1);
    else if (e.key === 'ArrowRight') go(at < 0 ? 0 : at + 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(snap.length - 1);
    else if (e.key === 'Escape' && scrub !== null) {
      e.preventDefault();
      setScrub(null);
    }
  };

  const rows: ScrubRow[] = useMemo(() => {
    if (scrub === null) return [];
    return visible.map((l) => {
      const v = valueAt(
        l.t,
        l.v,
        scrub,
        kind === 'steps' || l.binary || kind === 'bars' ? 'hold' : 'linear',
      );
      return {
        id: l.id,
        name: l.name,
        color: l.color,
        value:
          v === undefined
            ? '-'
            : l.binary
              ? v
                ? 'on'
                : 'off'
              : withUnit(shortNumber(v) ?? String(v), l.unit),
      };
    });
  }, [scrub, visible, kind]);

  const draw = level !== 'off';
  const label = (s: ScrubRow) => `${s.name} ${s.value}`;
  return (
    <div
      ref={box}
      className="mvc"
      data-mlevel={level}
      data-glow={glow || undefined}
      style={{ height }}
    >
      {model && (
        <div
          className="mvc-focus"
          tabIndex={0}
          role="group"
          aria-label="Chart. Arrow keys move through time, Escape stops."
          onKeyDown={key}
          onBlur={() => setScrub(null)}
        >
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={summary}
          >
            <defs>
              {model.drawn.map((d, i) => (
                <linearGradient key={d.line.id} id={`${uid}g${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0"
                    style={{ stopColor: d.line.color }}
                    stopOpacity={lines.length > 1 ? 0.26 : 0.5}
                  />
                  <stop offset="1" style={{ stopColor: d.line.color }} stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>
            <YAxis
              ticks={model.scales[0].ticks}
              y={model.scales[0].y}
              left={plotL}
              right={plotR}
              side={0}
            />
            {hasRight && (
              <YAxis
                ticks={model.scales[1].ticks}
                y={model.scales[1].y}
                left={plotL}
                right={plotR}
                side={1}
                grid={false}
              />
            )}
            <XAxis
              ticks={axisTicks(from, to, width < 360 ? 4 : 5)}
              x={model.x}
              y={height - 5}
              from={from}
              to={to}
              left={plotL}
              right={plotR}
            />
            {kind === 'bars'
              ? model.drawn.map((d, i) => (
                  <BarLayer
                    key={d.line.id}
                    model={model}
                    d={d}
                    i={i}
                    count={model.drawn.length}
                    stacked={stacked}
                    draw={draw}
                  />
                ))
              : model.drawn.map((d, i) => (
                  <SeriesLayer
                    key={d.line.id}
                    d={d}
                    below={stacked ? model.drawn[i - 1]?.pts : undefined}
                    fill={kind === 'area' || stacked ? `url(#${uid}g${i})` : undefined}
                    smooth={smooth}
                    base={model.base}
                    draw={draw}
                  />
                ))}
            {scrub !== null && (
              <g aria-hidden pointerEvents="none">
                <line
                  className="mvc-rule"
                  x1={model.x(scrub)}
                  x2={model.x(scrub)}
                  y1={plotT}
                  y2={plotB}
                />
                {model.drawn.map((d, di) => {
                  const v = valueAt(d.line.t, d.line.v, scrub, d.steps ? 'hold' : 'linear');
                  const top =
                    model.layers && !d.line.binary
                      ? model.layers[di].y1[nearestIndex(model.grid, scrub)]
                      : v;
                  return top === undefined ? null : (
                    <circle
                      key={d.line.id}
                      className="mvc-dot"
                      cx={model.x(scrub)}
                      cy={model.yFor(d.slot)(top)}
                      r={6}
                      fill={d.line.color}
                    />
                  );
                })}
              </g>
            )}
            <rect
              className="mvc-hit"
              data-noswipe=""
              x={plotL}
              y={plotT}
              width={Math.max(0, plotR - plotL)}
              height={plotB - plotT}
              fill="transparent"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                move(e);
              }}
              onPointerMove={move}
              onPointerUp={lift}
              onPointerCancel={() => setScrub(null)}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setScrub(null);
              }}
            />
          </svg>
          {scrub !== null && (
            <ScrubTip onRight={model.x(scrub) > (plotL + plotR) / 2} time={scrub} rows={rows} />
          )}
          <p className="sr-only" aria-live="polite">
            {scrub === null ? '' : rows.map(label).join(', ')}
          </p>
        </div>
      )}
    </div>
  );
}

/** A line, step or area of one series (or the band of one stack layer). */
function SeriesLayer({
  d,
  below,
  fill,
  smooth,
  base,
  draw,
}: {
  d: Drawn;
  below?: Pt[];
  fill?: string;
  smooth: boolean;
  base: number;
  draw: boolean;
}) {
  const curve = smooth && !d.steps;
  const top = d.steps ? stepPath(d.pts) : linePath(d.pts, curve);
  const area = fill
    ? below
      ? bandPath(d.pts, below, d.steps)
      : areaPath(d.pts, base, { smooth: curve, steps: d.steps })
    : '';
  const cls = draw ? 'mvc-line mvc-draw' : 'mvc-line';
  return (
    <g>
      {area && <path className={draw ? 'mvc-fill mvc-fade' : 'mvc-fill'} d={area} fill={fill} />}
      <path
        className={cls}
        d={top}
        pathLength={1}
        stroke={d.line.color}
        style={{ color: d.line.color }}
      />
    </g>
  );
}

/** The bars of one series: side by side with the others, or one on top of the other when stacked. */
function BarLayer({
  model,
  d,
  i,
  count,
  stacked,
  draw,
}: {
  model: Model;
  d: Drawn;
  i: number;
  count: number;
  stacked: boolean;
  draw: boolean;
}) {
  const cell =
    (model.x(model.grid[model.grid.length - 1]) - model.x(model.grid[0])) /
    Math.max(1, model.grid.length - 1);
  const group = stacked ? 1 : count;
  const w = (cell * 0.74) / group;
  const centres = model.grid.map((g) => model.x(g) + (stacked ? 0 : (i - (count - 1) / 2) * w));
  const y = model.yFor(d.slot);
  const bottoms = model.grid.map((_, k) => (model.layers ? y(model.layers[i].y0[k]) : y(0)));
  return (
    <Bars
      d={barsPath(
        centres,
        w,
        d.pts.map((p) => p.y),
        bottoms,
      )}
      color={d.line.color}
      draw={draw}
    />
  );
}
