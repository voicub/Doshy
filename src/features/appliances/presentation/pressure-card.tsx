'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useState } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  displayUnit,
  formatChange,
  formatPressure,
  fromHpa,
  PRESSURE_PREFS,
} from '@/core/lib/pressure-unit.utils';
import { entityHpa, seaLevelFromStation } from '@/features/appliances/domain/pressure.utils';
import {
  tendencyArrow,
  trend3h,
  type Sample,
} from '@/features/appliances/domain/pressure-trend.utils';
import { loadPressureSamples } from '@/features/appliances/application/pressure-history.service';
import { usePressurePrefs } from '@/features/appliances/application/pressure-prefs.store';
import { homeAltitude } from '@/features/appliances/domain/pressure-prefs.utils';
import { useSiteState } from '@/features/site/application/site.store';
import { useDisplay } from '@/core/lib/display.store';
import Sparkline from '@/core/components/ui/sparkline';
import PanelState from '@/core/components/ui/panel-state';
import Segmented from '@/core/components/ui/segmented';

export default function PressureCard({ st }: { st: HAState }) {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const pref = useDisplay((s) => s.pressureUnit);
  const setUnit = useDisplay((s) => s.setPressureUnit);
  const p = usePressurePrefs();
  const terrain = useSiteState((s) => s.data?.terrain?.base);
  const native = st.entity_id.startsWith('weather.')
    ? st.attributes.pressure_unit
    : st.attributes.unit_of_measurement;
  useEffect(() => {
    const ctl = new AbortController();
    setSamples([]);
    setLoading(true);
    const load = async () => {
      try {
        const loaded = await loadPressureSamples(st.entity_id, native, 24, 288, ctl.signal);
        if (!ctl.signal.aborted) {
          setSamples(loaded);
          setError('');
        }
      } catch {
        if (!ctl.signal.aborted) setError('Home Assistant could not give the pressure history.');
      }
      if (!ctl.signal.aborted) setLoading(false);
    };
    const stop = startPolling(load, 300_000);
    return () => {
      ctl.abort();
      stop();
    };
  }, [st.entity_id, native, attempt]);
  const altitude = homeAltitude(p, terrain);
  const corrected =
    p.correct &&
    (p.entity === null || p.entity === st.entity_id) &&
    altitude !== undefined &&
    !/sea.?level|mslp|qnh/i.test(`${st.entity_id} ${st.attributes.friendly_name ?? ''}`);
  const fix = (hpa: number) => (corrected ? seaLevelFromStation(hpa, altitude ?? 0) : hpa);
  const series = samples.map((s) => ({ ...s, hpa: fix(s.hpa) }));
  const tendency = trend3h(series, Date.now());
  const hpa = entityHpa(st);
  const unit = displayUnit(pref, native);
  return (
    <section className="dc-trend pr-card" aria-label="Atmospheric pressure history">
      <b>{hpa !== undefined ? formatPressure(fix(hpa), pref, native) : 'Unavailable'}</b>
      {corrected && <small>Corrected to sea level</small>}
      <Segmented
        label="Pressure unit"
        value={pref}
        options={PRESSURE_PREFS}
        format={(v) => (v === 'auto' ? 'Auto' : v)}
        onChange={setUnit}
      />
      <p>
        {tendency
          ? `${tendencyArrow(tendency)} ${tendency.label} · ${formatChange(tendency.deltaHpa3h, pref, native)} / 3 h`
          : 'Three hours of history needed for a tendency.'}
      </p>
      <small>Last 24 h · {unit}</small>
      <PanelState
        loading={loading}
        label="Loading pressure history"
        lines={2}
        error={!!error && series.length === 0}
        errorTitle="No pressure history"
        errorText={error}
        still="The current reading still shows."
        onRetry={() => setAttempt((n) => n + 1)}
        empty={series.length === 0}
        emptyTitle="No history yet"
        emptyText="Home Assistant has not recorded this sensor yet."
      >
        <Sparkline
          width={260}
          height={44}
          line={{ t: series.map((s) => s.t), v: series.map((s) => fromHpa(s.hpa, unit)) }}
        />
        {error && (
          <p className="field-note warn" role="status">
            {error}
          </p>
        )}
      </PanelState>
    </section>
  );
}
