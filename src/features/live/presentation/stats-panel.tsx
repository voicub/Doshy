'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { fmtClock } from '@/features/live/domain/stats.utils';
import PanelState from '@/core/components/ui/panel-state';
import HudPanel from '@/core/components/ui/hud-panel';
import Segmented from '@/core/components/ui/segmented';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import {
  KpiRow,
  LightsSection,
  OpeningsSection,
  PowerSection,
  SkeletonSection,
  HumiditySection,
  TemperatureSection,
} from './stats/sections';
import { buildSpec } from '@/features/live/domain/stats-spec.utils';
import { useStatsData } from '@/features/live/application/use-stats-data';
import './stats/stats.css';

const RANGES = ['6H', '24H', '7D'] as const;
type Range = (typeof RANGES)[number];
const HOURS: Record<Range, number> = { '6H': 6, '24H': 24, '7D': 168 };

/** Right-side slide-over: KPIs plus temperature, humidity, power, lights and openings history from /api/ha/history. */
export default function StatsPanel({ onClose }: { onClose: () => void }) {
  const [range, setRange] = useState<Range>('24H');
  const plan = useStore((s) => s.plan);
  const ready = useStore((s) => Object.keys(s.states).length > 0);
  const spec = useMemo(
    () => (ready ? buildSpec(plan, useStore.getState().states) : null),
    [plan, ready],
  );
  const { data, error, busy, reload } = useStatsData(spec, HOURS[range]);
  const slot = useRef<HTMLDivElement>(null);

  useRestoreFocus();
  useEffect(() => {
    slot.current?.querySelector<HTMLElement>('.icon-btn')?.focus();
  }, []);

  const meta = data ? `Updated ${fmtClock(data.at)}` : busy ? 'Syncing' : '';
  return (
    <div ref={slot} style={{ display: 'contents' }}>
      <HudPanel title="Statistics" meta={meta} onClose={onClose} className="stats sheet">
        <div className="stats-bar">
          <Segmented label="Range" value={range} options={RANGES} onChange={setRange} />
          <button
            className="icon-btn tip"
            data-tip="Refresh"
            aria-label="Refresh statistics"
            onClick={reload}
          >
            <ArrowClockwiseIcon size={14} />
          </button>
        </div>
        <div className="stats-body" aria-busy={!data && !error}>
          <PanelState
            error={error && !data ? error : null}
            errorTitle="Could not load history"
            errorText={plainError(error, 'Doshy could not read the history.')}
            still="The live values on the plan keep updating."
            onRetry={reload}
            empty={!ready}
            emptyTitle="No devices yet"
            emptyText="Statistics appear once Home Assistant has reported its devices."
          >
            <>
              {spec && <KpiRow spec={spec} data={data} />}
              {data && data.failed.length > 0 && (
                <p className="st-warn" role="status">
                  Some of the history could not be loaded, so a few charts may be incomplete.
                </p>
              )}
              {spec && data ? (
                <>
                  <TemperatureSection spec={spec} data={data} />
                  <HumiditySection spec={spec} data={data} />
                  <PowerSection spec={spec} data={data} />
                  <LightsSection spec={spec} data={data} />
                  <OpeningsSection spec={spec} data={data} />
                </>
              ) : (
                <>
                  <SkeletonSection title="Temperature" height={170} />
                  <SkeletonSection title="Humidity" height={140} />
                  <SkeletonSection title="Power" height={170} />
                  <SkeletonSection title="Lights" height={120} />
                  <SkeletonSection title="Openings" height={70} />
                </>
              )}
            </>
          </PanelState>
        </div>
      </HudPanel>
    </div>
  );
}
