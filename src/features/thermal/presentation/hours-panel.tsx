'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { useMemo, useState } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import PanelState from '@/core/components/ui/panel-state';
import HudPanel from '@/core/components/ui/hud-panel';
import { paletteGradient } from '@/features/live/domain/heatmap-palette.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useRoomPicks } from '@/features/thermal/application/use-room-climate';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { hourMatrix, dayLabelOf } from '@/features/thermal/domain/hour-matrix.utils';
import { roomSegments } from '@/features/thermal/domain/room-metric.utils';
import { colorOf } from '@/features/thermal/domain/room-paint.utils';
import { toStepSeriesMap } from '@/features/thermal/domain/series-adapter.utils';
import { indoorRooms } from '@/features/thermal/domain/room-links.utils';
import {
  formatThermal,
  legendRange,
  THERMAL_DEFS,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { THERMAL_METRICS } from '@/features/thermal/domain/thermal.model';
import { useHistorySeries } from '@/features/time-machine/application/history-series.service';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { useReplay } from '@/features/replay/application/replay.store';
import './climate.css';

const DAYS = 7;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTE = 60_000;

/** 24 hours by 7 days of one room: each cell is the average of that clock hour. Tap a cell to ask why it was cold, or to see the house at that moment. */
export default function HoursPanel({ onClose }: { onClose: () => void }) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const picks = useRoomPicks();
  const { metric, palette, roomId, setMetric, open } = useThermalUi();
  const cursor = useTimeCursor((s) => s.at);
  const rooms = useMemo(
    () => indoorRooms(plan).filter((r) => picks[r.id]?.[metric]),
    [plan, picks, metric],
  );
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const ids = useMemo(
    () => (room ? (picks[room.id]?.[metric]?.ids ?? []) : []),
    [room, picks, metric],
  );
  const [sel, setSel] = useState<{ d: number; h: number } | null>(null);
  const end = Math.floor((cursor ?? Date.now()) / MINUTE) * MINUTE;
  const load = useHistorySeries(ids, end - DAYS * 24 * 3_600_000, end, {
    points: 168,
    enabled: ids.length > 0,
  });
  const matrix = useMemo(() => {
    if (!load.bundle) return null;
    const segs = roomSegments(
      metric,
      ids,
      toStepSeriesMap(load.bundle.series),
      states,
      end - DAYS * 24 * 3_600_000,
      end,
    );
    return hourMatrix(segs, end, DAYS);
  }, [load.bundle, metric, ids, states, end]);
  const range = matrix
    ? legendRange(
        metric,
        'mean',
        [matrix.min, matrix.max].filter((v): v is number => v !== null),
      )
    : ([0, 1] as const);
  const cellTime = (d: number, h: number) =>
    matrix ? new Date(new Date(matrix.days[d]).setHours(h, 30, 0, 0)).getTime() : 0;
  const chosen = sel && matrix ? matrix.cells[sel.d][sel.h] : null;
  return (
    <HudPanel title="Hours by day" onClose={onClose} className="drawer cl-panel">
      <div className="cl-body">
        <div className="cl-chips" role="group" aria-label="Metric">
          {THERMAL_METRICS.map((m) => (
            <button
              key={m}
              type="button"
              className="eb-chip cl-chip"
              aria-pressed={m === metric}
              onClick={() => setMetric(m)}
            >
              {THERMAL_DEFS[m].short}
            </button>
          ))}
        </div>
        {rooms.length === 0 ? (
          <EmptyState
            title={`No ${THERMAL_DEFS[metric].label.toLowerCase()} sensor yet`}
            text="Put a sensor in a room in Link mode, or pick another metric above."
          />
        ) : (
          <label className="cl-field">
            <span>Room</span>
            <select
              value={room?.id ?? ''}
              onChange={(e) => {
                setSel(null);
                open('hours', e.target.value);
              }}
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <PanelState
          loading={load.status === 'loading'}
          label="Loading seven days of history"
          lines={5}
          error={load.error}
          errorTitle="Could not load the history"
          errorText={plainError(load.error, 'Doshy could not read the last seven days.')}
          still="The live temperatures on the plan keep updating."
          onRetry={load.retry}
        >
          {matrix && (
            <>
              <div className="cl-hours" aria-hidden>
                <span />
                {HOURS.map((h) => (
                  <span key={h}>{h % 6 === 0 ? h : ''}</span>
                ))}
              </div>
              <div
                className="cl-grid"
                role="grid"
                aria-label={`${room?.name ?? 'Room'} ${THERMAL_DEFS[metric].label.toLowerCase()} by hour`}
              >
                {matrix.days.map((day, d) => (
                  <div key={day} role="row" style={{ display: 'contents' }}>
                    <b role="rowheader">{dayLabelOf(day)}</b>
                    {HOURS.map((h) => {
                      const v = matrix.cells[d][h];
                      const label = v === null ? 'no data' : formatThermal(metric, 'mean', v);
                      return (
                        <button
                          key={h}
                          type="button"
                          role="gridcell"
                          className="cl-cell"
                          data-empty={v === null}
                          disabled={v === null}
                          aria-label={`${dayLabelOf(day)} ${String(h).padStart(2, '0')}:00, ${label}`}
                          aria-selected={sel?.d === d && sel.h === h}
                          title={`${String(h).padStart(2, '0')}:00  ${label}`}
                          style={
                            v === null
                              ? undefined
                              : {
                                  background: `rgb(${colorOf(metric, v, range, palette).join(',')})`,
                                  outline:
                                    sel?.d === d && sel.h === h
                                      ? '2px solid var(--text)'
                                      : undefined,
                                }
                          }
                          onClick={() => setSel({ d, h })}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div
                className="cl-scale"
                style={{ background: paletteGradient(palette) }}
                role="img"
                aria-label="Colour scale"
              />
              <div className="cl-scale-ends">
                <span>{formatThermal(metric, 'mean', range[0])}</span>
                <span>{formatThermal(metric, 'mean', range[1])}</span>
              </div>
              <p className="cl-sentence">
                {sel && chosen !== null
                  ? `${dayLabelOf(matrix.days[sel.d])} ${String(sel.h).padStart(2, '0')}:00: ${formatThermal(metric, 'mean', chosen)}.`
                  : 'Tap an hour to see it. Grey hours have no data.'}
              </p>
              {sel && chosen !== null && (
                <div className="cl-actions">
                  {metric === 'temperature' && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => open('why', room?.id, cellTime(sel.d, sel.h))}
                    >
                      Why was it like this?
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void useReplay.getState().jumpTo(cellTime(sel.d, sel.h))}
                  >
                    Show the house then
                  </button>
                </div>
              )}
            </>
          )}
        </PanelState>
      </div>
    </HudPanel>
  );
}
