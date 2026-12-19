'use client';
import { CaretDownIcon } from '@phosphor-icons/react';
import { useRef } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import MonoLabel from '@/core/components/ui/mono-label';
import useRovingToolbar from '@/core/hooks/use-roving-toolbar';
import CalendarChip from '@/features/calendar/presentation/calendar-chip';
import InboxChip from '@/features/alerts/presentation/inbox-chip';
import LaundryChip from '@/features/devices/presentation/laundry-chip';
import { ClimateChip, OpenChip } from '@/features/live/presentation/status-chips';
import { useStore } from '@/features/plans/application/plans.store';
import { useClockText, useGlance } from './glance-parts';
import './glance-strip.css';

/**
 * The regular layout's glance strip: the few numbers worth a look from across the room (lights on, open windows, the thermostat, outside, power), the calendar and the bell, and the
 * Scene button that holds everything about how the house looks. One tab stop (arrow keys move inside, like a toolbar). The outside and power numbers open the house card.
 * Compact layouts have their own strip (compact-strip.tsx) built from the same pieces.
 */
export default function GlanceStrip({
  lit,
  total,
  climate,
  onClimate,
}: {
  lit: number;
  total: number;
  climate: boolean;
  onClimate: () => void;
}) {
  const view = useStore((s) => s.view);
  const live = view === 'live';
  const sceneOpen = useChromeUi((s) => s.scene);
  const houseOpen = useChromeUi((s) => s.house);
  const clock = useClockText();
  const { Glyph, out, power, summary } = useGlance();
  const row = useRef<HTMLDivElement>(null);
  useRovingToolbar(row);

  return (
    <section className="glance" aria-label="House at a glance">
      <div className="glance-row hud" role="toolbar" aria-label="Status and scene" ref={row}>
        <div className="gl-cell gl-clock">
          <MonoLabel>Time</MonoLabel>
          <time className="t-val">{clock}</time>
        </div>
        {total > 0 && (
          <div className="gl-cell" role="group" aria-label={`${lit} of ${total} lights on`}>
            <MonoLabel>Lights</MonoLabel>
            <span className="t-val">
              {lit}
              <i>/</i>
              {total}
            </span>
          </div>
        )}
        {live && (
          <>
            <OpenChip />
            <LaundryChip max={1} />
            <ClimateChip active={climate} onClick={onClimate} />
            <button
              type="button"
              className="t-btn gl-house"
              aria-expanded={houseOpen}
              aria-label={`${summary}. Open the house card`}
              onClick={() => useChromeUi.getState().setHouse(!houseOpen)}
            >
              <MonoLabel>Outside</MonoLabel>
              <span className="t-val">
                {out === '--' ? '--' : out.replace('°', '')}
                <small className="t-unit">{out === '--' ? '' : '°C'}</small>
              </span>
              <MonoLabel className="gl-power">Power</MonoLabel>
              <span className="t-val gl-power">
                {power === undefined ? '--' : power}
                <small className="t-unit">W</small>
              </span>
            </button>
          </>
        )}
        <CalendarChip />
        <InboxChip />
        {(live || view === 'ha') && (
          <button
            type="button"
            className="t-btn gl-scene"
            aria-haspopup="dialog"
            aria-expanded={sceneOpen}
            title="Time of day, weather, season, cut-away, cinema, compass"
            onClick={() => useChromeUi.getState().setScene(!sceneOpen)}
          >
            <Glyph size={16} aria-hidden />
            <span>Scene</span>
            <CaretDownIcon size={12} aria-hidden />
          </button>
        )}
      </div>
    </section>
  );
}
