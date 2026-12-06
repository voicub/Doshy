'use client';
import {
  CaretDownIcon,
  CaretUpIcon,
  MapPinLineIcon,
  PencilSimpleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import useReportInset from '@/core/hooks/use-report-inset';
import useSwipeClose from '@/core/hooks/use-swipe-close';
import { useStore } from '@/features/plans/application/plans.store';
import { useHouseLive, useLiveHistory, useLiveRooms } from '@/features/live/application/live.store';
import { useHouseDay } from '@/features/live/application/use-house-day';
import { initials, type HouseLive } from '@/features/live/domain/live.utils';
import { colorOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import { usePresence } from '@/features/presence/application/presence.store';
import { usePeopleUi } from '@/features/presence/application/people-ui.store';
import { useOccupancyUi } from '@/features/occupancy/application/occupancy-ui.store';
import { LaundryRow } from '@/features/devices/presentation/laundry-chip';
import {
  ClimatePair,
  CollapsedSummary,
  PowerBlock,
  RoomTiles,
} from '@/features/live/presentation/live-bar-parts';
import MonoLabel from '@/core/components/ui/mono-label';
import { PressureRow } from '@/features/appliances/presentation/pressure-bits';
import '@/features/live/presentation/live.css';
import '@/features/presence/presentation/people.css';

/** Who is home: a chip per person (their letter and colour from the presence settings), and the pencil that opens the people sheet. */
function PeopleRow({ persons }: { persons: HouseLive['persons'] }) {
  const prefs = usePresence((s) => s.people);
  return (
    <div className="lb-people">
      <MonoLabel>People</MonoLabel>
      <span className="lb-chips" role="list" aria-label="People">
        {persons.map((p) => {
          const pf = prefsOf({ people: prefs }, p.entity);
          const state = p.home ? 'home' : 'away';
          return (
            <span
              key={p.entity}
              role="listitem"
              className={`lb-person ${p.home ? '' : 'away'} ${pf.enabled ? 'tinted' : ''}`}
              style={{ ['--pc' as string]: colorOf(p.entity, pf) }}
              title={`${p.name}: ${state}`}
              aria-label={`${p.name}: ${state}`}
            >
              {pf.letter ?? initials(p.name)}
              {!p.home && <small className="lb-away">away</small>}
            </span>
          );
        })}
      </span>
      <button
        type="button"
        className="lb-edit"
        aria-label="Choose who shows up in the home"
        title="Choose who shows up in the home"
        onClick={() => usePeopleUi.getState().setOpen(true)}
      >
        <PencilSimpleIcon size={13} aria-hidden />
      </button>
      <button
        type="button"
        className="lb-edit"
        aria-label="Who is where"
        title="Who is where, and privacy"
        onClick={() => useOccupancyUi.getState().setOpen(true)}
      >
        <MapPinLineIcon size={13} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Whole-flat live HUD: power with a 5-minute trace, indoor / outside climate, people, and a tile per room that has sensors. `sheet`: the compact layout's "house now" card (always open, closed with its X).
 * `onClose`: the regular layout's card opened from the glance numbers (always open, closed with its X); with neither it is the pinned card of a screen 1600 px wide or more, which collapses.
 */
export default function LiveBar({
  sheet,
  onClose,
}: { sheet?: () => void; onClose?: () => void } = {}) {
  // collapsed by default on narrow (tablet portrait / phone) screens, where it would cover the scene and the mode bar
  const [openState, setOpen] = useState(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 901px)').matches,
  );
  const open = !!sheet || !!onClose || openState;
  const root = useRef<HTMLElement>(null);
  useReportInset(root, !!sheet);
  const swipe = useSwipeClose(() => sheet?.());
  const plan = useStore((s) => s.plan);
  const house = useHouseLive();
  const rooms = useLiveRooms();
  const history = useLiveHistory();
  const { todayKwh, maxW } = useHouseDay();

  const tiles = plan.rooms.filter(
    (r) =>
      !r.parent && (rooms[r.id]?.temp || rooms[r.id]?.humidity || rooms[r.id]?.presence != null),
  );
  const peak = house.powerW === undefined ? maxW : Math.max(maxW ?? 0, house.powerW);

  return (
    <aside
      ref={root}
      className={`hud livebar brackets${sheet ? ' csheet' : ''}`}
      data-open={open}
      aria-label={sheet || onClose ? 'House now' : 'Live statistics'}
    >
      <div className="lb-head" {...(sheet ? swipe : {})}>
        <MonoLabel>{sheet || onClose ? 'House now' : 'Live'}</MonoLabel>
        {!open && <CollapsedSummary house={house} />}
        {sheet ? (
          <button
            className="icon-btn csheet-close"
            style={{ marginLeft: 'auto' }}
            aria-label="Close house card"
            onClick={sheet}
          >
            <XIcon size={18} />
          </button>
        ) : onClose ? (
          <button
            className="icon-btn"
            style={{ marginLeft: 'auto' }}
            aria-label="Close house card"
            onClick={onClose}
          >
            <XIcon size={14} />
          </button>
        ) : (
          <button
            className="icon-btn"
            style={{ marginLeft: open ? 'auto' : 0 }}
            aria-expanded={open}
            aria-label={open ? 'Collapse live statistics' : 'Expand live statistics'}
            onClick={() => setOpen(!open)}
          >
            {open ? <CaretDownIcon size={14} /> : <CaretUpIcon size={14} />}
          </button>
        )}
      </div>
      {open && (
        <>
          <PowerBlock house={house} history={history.house} todayKwh={todayKwh} peak={peak} />
          <ClimatePair house={house} />
          <PressureRow />
          {house.persons.length > 0 && <PeopleRow persons={house.persons} />}
          <LaundryRow />
          {tiles.length > 0 && <RoomTiles tiles={tiles} rooms={rooms} history={history} />}
        </>
      )}
    </aside>
  );
}
