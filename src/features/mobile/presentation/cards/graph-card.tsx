'use client';
import { useEffect, useMemo, useState } from 'react';
import { minMaxAvg } from '@/features/mobile/domain/charts.utils';
import { seriesColor } from '@/core/utils/chart-colors.utils';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import {
  RANGES,
  RANGE_IDS,
  describeChart,
  describeSeries,
  historyStart,
  isRange,
  unitOf,
  type RangeId,
} from '@/features/mobile/domain/mobile-history-data.utils';
import {
  autoCard,
  cardEntities,
  nameOf,
  shortNumber,
  withUnit,
} from '@/features/mobile/domain/mobile-view.utils';
import { fmtStamp } from '@/features/live/domain/stats.utils';
import MobileTable from '@/features/mobile/presentation/mobile-table';
import Chart, { type ChartKind, type ChartLine } from '@/features/mobile/presentation/charts/chart';
import Legend from '@/features/mobile/presentation/charts/legend';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { AutoNote, Empty } from '@/features/mobile/presentation/tile';
import { useHistorySeries } from '@/features/mobile/application/use-history-series';

const KINDS: readonly ChartKind[] = ['line', 'area', 'bars', 'steps'];
const MAX_LINES = 6;
const num = (n: number, unit: string) => withUnit(shortNumber(n) ?? String(n), unit);

/** One range switch: a radio group of pills (arrow keys move inside it). */
function RangeSwitch({ value, onPick }: { value: RangeId; onPick: (r: RangeId) => void }) {
  return (
    <div className="mvg-seg" role="radiogroup" aria-label="Time range">
      {RANGE_IDS.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={r === value}
          aria-label={`Last ${RANGES[r].label}`}
          onClick={() => onPick(r)}
        >
          {RANGES[r].short}
        </button>
      ))}
    </div>
  );
}

/** The numbers behind the picture, for anyone who cannot see it, plus the devices' own table. */
function DataTable({ lines, ids }: { lines: ChartLine[]; ids: string[] }) {
  return (
    <div className="mvg-data">
      <div
        className="mvg-scroll"
        tabIndex={0}
        role="group"
        aria-label="Values table, scrolls sideways"
      >
        <table className="mvg-table">
          <thead>
            <tr>
              <th scope="col">Sensor</th>
              <th scope="col">Now</th>
              <th scope="col">Low</th>
              <th scope="col">Average</th>
              <th scope="col">High</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const m = minMaxAvg(l.v);
              const w = (n?: number) =>
                n === undefined ? '-' : l.binary ? `${Math.round(n * 100)}%` : num(n, l.unit);
              return (
                <tr key={l.id}>
                  <th scope="row">{l.name}</th>
                  <td>
                    {l.binary ? (l.v[l.v.length - 1] ? 'On' : 'Off') : w(l.v[l.v.length - 1])}
                  </td>
                  <td>{l.binary ? '' : w(m?.min)}</td>
                  <td>
                    {w(m?.avg)}
                    {l.binary ? ' on' : ''}
                  </td>
                  <td>{l.binary ? '' : w(m?.max)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <MobileTable
        ids={ids}
        init={{
          colState: true,
          colRoom: false,
          colChanged: true,
          valueOnly: false,
          sort: 'name',
          compact: true,
          group: false,
        }}
      />
    </div>
  );
}

/** The Graph card: history of up to six sensors as a line, area, bars or steps, with a range switch, a scrub tooltip, a legend and a table to read it as numbers. */
export default function GraphCard({ card: own }: CardProps) {
  const { home } = useMobile();
  const { card, auto } = autoCard(own, home);
  const ids = cardEntities(card, home).slice(0, MAX_LINES);
  const optRange = cardOption(card, 'range');
  const base: RangeId = isRange(optRange) ? optRange : '24h';
  const [picked, setPicked] = useState<RangeId | null>(null);
  useEffect(() => setPicked(null), [base]); // a new default from the configurator wins over an old tap
  const range = picked ?? base;
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [asTable, setAsTable] = useState(false);
  const { history, status, error, reload } = useHistorySeries(ids, range);
  const optKind = cardOption(card, 'chart');
  const kind = KINDS.find((k) => k === optKind) ?? 'line';

  const lines: ChartLine[] = useMemo(
    () =>
      (history?.series ?? []).map((s) => ({
        ...s,
        name: nameOf(s.id, home.states),
        unit: s.binary ? '' : unitOf(home.states[s.id]),
        color: seriesColor(ids.indexOf(s.id)),
      })),
    [history, home.states, ids],
  );
  const toggle = (id: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else if (lines.length - next.size > 1) next.add(id);
      return next;
    });

  if (!ids.length) return <Empty>Pick the sensors to chart.</Empty>;
  const summary = describeChart(
    range,
    lines.map((l) => describeSeries(l.name, l.unit, l)),
  );
  const start = history ? historyStart(history) : null;
  const single = lines.length === 1 ? lines[0] : null;
  const m = single && !single.binary ? minMaxAvg(single.v) : null;

  return (
    <div className="mvg">
      <div className="mvg-bar">
        <RangeSwitch value={range} onPick={setPicked} />
        {lines.length > 0 && (
          <button
            type="button"
            className="mvg-link"
            aria-pressed={asTable}
            onClick={() => setAsTable(!asTable)}
          >
            {asTable ? 'Show chart' : 'Show as table'}
          </button>
        )}
      </div>
      {status === 'loading' && (
        <div
          className="mv-shimmer"
          style={{ height: 168, borderRadius: 'var(--r)' }}
          role="status"
          aria-label="Loading the chart"
        />
      )}
      {status === 'error' && (
        <p className="mv-empty" role="alert">
          The history is not available ({error}).{' '}
          <button type="button" className="mvg-link" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {lines.length > 0 && !asTable && (
        <>
          <Chart
            lines={lines}
            kind={kind}
            smooth={cardOption(card, 'smooth') !== false}
            stack={cardOption(card, 'stack') === true}
            from={history?.from ?? 0}
            to={history?.to ?? 1}
            summary={summary}
            hidden={hidden}
            glow={cardOption(card, 'glow') !== false}
          />
          {single && m ? (
            <p className="mvg-read">
              <span>
                Now <b>{num(single.v[single.v.length - 1], single.unit)}</b>
              </span>
              <span>
                Low <b>{num(m.min, single.unit)}</b>
              </span>
              <span>
                High <b>{num(m.max, single.unit)}</b>
              </span>
              <span>
                Average <b>{num(m.avg, single.unit)}</b>
              </span>
            </p>
          ) : (
            lines.length > 1 && (
              <Legend
                hidden={hidden}
                onToggle={toggle}
                items={lines.map((l) => ({
                  id: l.id,
                  name: l.name,
                  color: l.color,
                  value: l.binary
                    ? l.v[l.v.length - 1]
                      ? 'on'
                      : 'off'
                    : num(l.v[l.v.length - 1], l.unit),
                }))}
              />
            )
          )}
        </>
      )}
      {lines.length > 0 && asTable && <DataTable lines={lines} ids={lines.map((l) => l.id)} />}
      {history && history.missing.length > 0 && (
        <p className="mvg-note">
          Not charted (no numbers to draw):{' '}
          {history.missing.map((id) => nameOf(id, home.states)).join(', ')}.
        </p>
      )}
      {start !== null && (
        <p className="mvg-note">Home Assistant only has history from {fmtStamp(start)}.</p>
      )}
      {auto && <AutoNote />}
    </div>
  );
}
