'use client';
import { HouseIcon, LightbulbIcon } from '@phosphor-icons/react';
import { useRef } from 'react';
import { useHomeLabel } from '@/features/homes/application/homes.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { HaStatus } from './brand';
import CalendarChip from '@/features/calendar/presentation/calendar-chip';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import useRovingToolbar from '@/core/hooks/use-roving-toolbar';
import InboxChip from '@/features/alerts/presentation/inbox-chip';
import LaundryChip from '@/features/devices/presentation/laundry-chip';
import { Equaliser } from '@/features/devices/presentation/media-bits';
import { useMediaUi } from '@/features/devices/application/media-ui.store';
import { OpenChip } from '@/features/live/presentation/status-chips';
import { PlanChip } from '@/features/plans/presentation/plan-switcher';
import { PressureStripItem } from '@/features/appliances/presentation/pressure-bits';
import { useClockText, useGlance } from './glance-parts';
import '@/core/components/ui/compact-chrome.css';
import '@/core/components/ui/home-chip.css';

const STATUS_TEXT: Record<HaStatus, string> = {
  loading: 'connecting',
  online: 'online',
  offline: 'offline',
};

/**
 * The always-on top strip of the compact layout: Home Assistant state, the time, the numbers you glance at on a wall display (outside and inside temperature, power, lights on)
 * and alerts (open windows, notifications). Tapping the numbers opens the "house now" card. The Scene button (sky, time, weather, compass) shows where the strip has room; on a phone
 * it is in Tools. Calendar and inbox keep polling from here. One tab stop: arrow keys move inside, like a toolbar. The menu is the Tools button of the bottom bar.
 */
export default function CompactStrip({
  status,
  lit,
  total,
  live,
}: {
  status: HaStatus;
  lit: number;
  total: number;
  live: boolean;
}) {
  const home = useHomeLabel(); // null while there is only one home
  const plansOpen = useChromeUi((s) => s.plans);
  const houseOpen = useChromeUi((s) => s.house);
  const sceneOpen = useChromeUi((s) => s.scene);
  const mediaOpen = useMediaUi((s) => s.open);
  const playing = useStore((s) =>
    Object.values(s.states).some(
      (e) =>
        e.entity_id.startsWith('media_player.') &&
        (e.state === 'playing' || e.state === 'buffering'),
    ),
  );
  const clock = useClockText();
  const { Glyph, out, inside, power, summary } = useGlance();
  const row = useRef<HTMLElement>(null);
  useRovingToolbar(row);

  return (
    <header className="cstrip hud" data-live={live} role="toolbar" aria-label="Status" ref={row}>
      <span
        className={`cs-ha ${status}`}
        role="status"
        aria-label={`Home Assistant ${STATUS_TEXT[status]}${home ? `, ${home}` : ''}`}
        title={home ?? undefined}
      >
        <i className="dot" aria-hidden />
        {status !== 'online' && <span className="cs-ha-text">{STATUS_TEXT[status]}</span>}
        {home && <span className="cs-ha-home">{home}</span>}
      </span>
      <time className="cs-clock">{clock}</time>
      <PlanChip
        compact
        open={plansOpen}
        onClick={() => useChromeUi.getState().setPlans(!plansOpen)}
      />
      {live && (
        <button
          type="button"
          className="cs-house"
          aria-expanded={houseOpen}
          aria-label={`${summary}. Open the house card`}
          onClick={() => useChromeUi.getState().setHouse(!houseOpen)}
        >
          <span className="cs-item">
            <Glyph size={20} aria-hidden />
            <b>{out}</b>
            <small>out</small>
          </span>
          <span className="cs-item">
            <HouseIcon size={20} aria-hidden />
            <b>{inside}</b>
            <small>in</small>
          </span>
          <PressureStripItem />
          {power !== undefined && (
            <span className="cs-item cs-power">
              <b>{power}</b>
              <small>W</small>
            </span>
          )}
        </button>
      )}
      {live && total > 0 && (
        <span className="cs-item cs-lights" role="img" aria-label={`${lit} of ${total} lights on`}>
          <LightbulbIcon size={20} aria-hidden />
          <b>
            {lit}
            <i>/</i>
            {total}
          </b>
        </span>
      )}
      <span className="cs-gap" />
      {live && <OpenChip />}
      {live && <LaundryChip max={1} />}
      {playing && (
        <button
          type="button"
          className="t-btn cs-media"
          aria-pressed={mediaOpen}
          aria-label="Media: something is playing. Open the player"
          onClick={() => useMediaUi.getState().toggle()}
        >
          <Equaliser playing size={20} />
        </button>
      )}
      <CalendarChip />
      <InboxChip />
      {live && (
        <button
          type="button"
          className="t-btn cs-scene"
          aria-haspopup="dialog"
          aria-expanded={sceneOpen}
          aria-label="Scene and sky"
          onClick={() => useChromeUi.getState().setScene(!sceneOpen)}
        >
          <Glyph size={20} aria-hidden />
        </button>
      )}
    </header>
  );
}
