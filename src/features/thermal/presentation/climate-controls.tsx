'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { useClimatePaint } from '@/features/thermal/application/use-climate-paint';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { PALETTES, PALETTE_LABEL } from '@/features/live/domain/heatmap-palette.utils';
import {
  aggregateLabel,
  aggregatesFor,
  RANGES,
  RANGE_LABEL,
  THERMAL_DEFS,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { THERMAL_METRICS } from '@/features/thermal/domain/thermal.model';
import PanelState from '@/core/components/ui/panel-state';
import Segmented from '@/core/components/ui/segmented';
import './climate.css';

/** The Rooms layer's controls under its row in the Layers panel: what to colour, over which time, the colours, and the two charts. */
export default function ClimateControls() {
  const ui = useThermalUi();
  const paint = useClimatePaint();
  const counts = Object.fromEntries(
    THERMAL_METRICS.map((m) => [
      m,
      Object.values(paint.picks).filter((p) => (p[m]?.ids.length ?? 0) > 0).length,
    ]),
  );
  const missing =
    Object.values(paint.picks).length -
    Object.values(paint.numbers).filter((v) => v !== null).length;
  const aggs = aggregatesFor(ui.metric);
  return (
    <div className="cl-controls">
      <div className="cl-chips" role="group" aria-label="What to colour the rooms by">
        {THERMAL_METRICS.map((m) => (
          <button
            key={m}
            type="button"
            className="eb-chip cl-chip"
            aria-pressed={m === ui.metric}
            disabled={counts[m] === 0}
            title={
              counts[m] === 0
                ? `No ${THERMAL_DEFS[m].label.toLowerCase()} sensor found in any room`
                : `${counts[m]} rooms have one`
            }
            onClick={() => ui.setMetric(m)}
          >
            {THERMAL_DEFS[m].short}
          </button>
        ))}
      </div>
      <Segmented
        label="Time range"
        value={ui.range}
        options={RANGES}
        format={(r) => (r === 'now' ? 'Now' : r)}
        onChange={ui.setRange}
      />
      {ui.range !== 'now' && aggs.length > 1 && (
        <label className="cl-field">
          <span>Show</span>
          <select
            value={ui.agg}
            onChange={(e) => ui.setAgg(aggs.find((a) => a === e.target.value) ?? 'mean')}
          >
            {aggs.map((a) => (
              <option key={a} value={a}>
                {aggregateLabel(a, ui.metric)}
              </option>
            ))}
          </select>
        </label>
      )}
      <Segmented
        label="Colours"
        value={ui.palette}
        options={PALETTES}
        format={(p) => PALETTE_LABEL[p]}
        onChange={ui.setPalette}
      />
      <PanelState
        loading={paint.loading}
        label={`Loading ${RANGE_LABEL[ui.range]} of history`}
        lines={2}
        error={paint.error}
        errorTitle="Could not load the history"
        errorText={plainError(paint.error, 'Doshy could not read the history.')}
        still="The live readings keep updating."
        onRetry={paint.retry}
      >
        <p className="cl-note" role="status">
          {ui.range === 'now'
            ? 'Live readings.'
            : `${RANGE_LABEL[ui.range]}${paint.resolution ? `, ${paint.resolution}` : ''}.`}
          {missing > 0 ? ` ${missing} rooms are grey: no sensor or no data.` : ''}
        </p>
      </PanelState>
      <div className="cl-actions">
        <button type="button" className="btn" onClick={() => ui.open('hours')}>
          Hours by day
        </button>
        {ui.metric === 'temperature' && (
          <button type="button" className="btn" onClick={() => ui.open('why')}>
            Why was it cold?
          </button>
        )}
      </div>
    </div>
  );
}
