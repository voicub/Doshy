'use client';
import { BrowserIcon } from '@phosphor-icons/react';
import { useMemo, type ReactNode } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { fmtRh, fmtTemp, sinceLabel, type RoomLive } from '@/features/live/domain/live.utils';
import { levelIdOf, sortedLevels } from '@/features/plans/domain/levels.utils';
import { openOpenings } from '@/features/plans/domain/openings.utils';
import { lightInfo, rgbCss } from '@/features/devices/domain/light.utils';
import { roomSummary, type RoomSummary } from '@/features/plans/domain/rooms.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useRoomFanIds } from '@/features/plans/application/use-room-fan';
import type { Room } from '@/features/plans/domain/plan.model';
import RoomFanButton from '@/features/plans/presentation/room-fan-button';
import { useLiveRooms } from '@/features/live/application/live.store';
import MonoLabel from '@/core/components/ui/mono-label';
import { useVp } from '@/core/hooks/use-vp';
import './room-rail.css';
import '@/features/live/presentation/live.css';
import './room-isolate.css';

const MAX_BARS = 8;
const FALLBACK_LIGHT = '#ffc680';

type RailRowProps = {
  r: RoomSummary;
  compact: boolean;
  live: RoomLive | undefined;
  states: Record<string, HAState>;
  isOpen: boolean;
  isFocused: boolean;
  isIsolated: boolean;
};

/** One room, one button. Live: tap enters the room (tap again leaves). Plan, Furniture, Link: tap focuses the room. */
function RailRow({ r, compact, live: l, states, isOpen, isFocused, isIsolated }: RailRowProps) {
  const room = useStore((s) => s.plan.rooms.find((x) => x.id === r.id));
  const setFocusRoom = useStore((s) => s.setFocusRoom);
  const setIsolatedRoom = useStore((s) => s.setIsolatedRoom);
  const pressed = compact ? isFocused : isIsolated;
  const bars = r.lights.entities.slice(0, MAX_BARS);
  const occ = l?.presence;
  const occTip =
    occ == null || l?.presenceSince === undefined
      ? ''
      : `${occ ? 'Occupied' : 'Empty'} ${sinceLabel(l.presenceSince, Date.now())}`;
  const watts = l?.powerW;
  const liveLabel = [
    l?.temp ? fmtTemp(l.temp) : '',
    l?.humidity ? `${fmtRh(l.humidity)} humidity` : '',
    occ == null ? '' : occ ? 'occupied' : 'empty',
    watts === undefined ? '' : `${Math.round(watts)} watts`,
  ]
    .filter(Boolean)
    .join(', ');
  const onClick = () =>
    compact ? setFocusRoom(isFocused ? null : r.id) : setIsolatedRoom(isIsolated ? null : r.id);
  const row = (
    <button
      type="button"
      className={`rail-item ${pressed ? 'active' : ''}`}
      aria-pressed={pressed}
      aria-label={`${r.name}, ${r.lights.on} of ${r.lights.total} lights on${liveLabel ? `, ${liveLabel}` : ''}${isOpen ? ', window open' : ''}`}
      title={liveLabel ? `${r.name}: ${liveLabel}` : undefined}
      onClick={onClick}
    >
      <span className="rail-top">
        <span>{r.name}</span>
        {isOpen && (
          <span className="rail-open" title="Window or door open">
            <BrowserIcon size={12} />
          </span>
        )}
        {occ != null && <i className={`occ ${occ ? 'on' : ''}`} title={occTip} />}
        {l?.temp && <small data-c={l.tempComfort}>{fmtTemp(l.temp)}</small>}
      </span>
      {bars.length ? (
        <span className="rail-bottom" aria-hidden>
          <span className="bars">
            {bars.map((id) => {
              const info = lightInfo(states[id], FALLBACK_LIGHT);
              return (
                <i
                  key={id}
                  className={info.on ? 'on' : ''}
                  style={info.on ? { ['--c' as string]: rgbCss(info.rgb) } : undefined}
                />
              );
            })}
          </span>
          <small className={r.lights.on ? 'lit' : ''}>{`${r.lights.on}/${r.lights.total}`}</small>
        </span>
      ) : (
        <span className="bars none" aria-hidden>
          --
        </span>
      )}
    </button>
  );
  // the fan sits beside the row, never inside its button; editing views leave switching to Live
  if (compact || !room) return row;
  return <FannedRow room={room}>{row}</FannedRow>;
}

/** A row, with the room's fan button beside it when the room has a fan. */
function FannedRow({ room, children }: { room: Room; children: ReactNode }) {
  const fans = useRoomFanIds(room).length;
  if (!fans) return <>{children}</>;
  return (
    <div className="rail-row">
      {children}
      <RoomFanButton room={room} variant="rail" />
    </div>
  );
}

/** `compact` (Plan, Furniture, Link): rows focus the room and show no live metrics; otherwise a row enters the room. */
export default function RoomRail({
  loading,
  compact = false,
}: {
  loading: boolean;
  compact?: boolean;
}) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const focusRoom = useStore((s) => s.focusRoom);
  const isolated = useStore((s) => s.isolatedRoom);
  const live = useLiveRooms();
  const { vp, orient } = useVp();
  // alcoves are part of their parent room (its summary already includes them)
  const openRooms = useMemo(
    () => new Set(openOpenings(plan, states).flatMap((o) => o.roomIds)),
    [plan, states],
  );
  const levels = useMemo(() => sortedLevels(plan), [plan]);
  const multi = levels.length > 1;
  const setActiveLevel = useStore((s) => s.setActiveLevel);
  const rooms = useMemo(() => {
    const list = plan.rooms
      .filter((r) => !r.parent)
      .map((r) => ({ ...roomSummary(plan, states, r), level: levelIdOf(plan, r) }));
    // several levels: lowest first, plan order kept within a level
    return multi ? levels.flatMap((lv) => list.filter((r) => r.level === lv.id)) : list;
  }, [plan, states, levels, multi]);

  // a phone held upright: the Room bar and the docked device list take over from the chips
  if (!compact && isolated && vp === 'tiny' && orient === 'portrait') return null;

  return (
    <nav className="rail" aria-label="Rooms" aria-busy={loading}>
      <MonoLabel className="rail-title">
        <span>Rooms</span>
        <b>{String(rooms.length).padStart(2, '0')}</b>
      </MonoLabel>
      {!loading && rooms.length === 0 && (
        <p className="hint">No rooms yet. Draw walls in Plan and the rooms appear here.</p>
      )}
      {loading
        ? Array.from({ length: Math.min(Math.max(rooms.length, 3), 7) }, (_, i) => (
            <div key={i} className="sk" style={{ animationDelay: `${i * 90}ms` }} />
          ))
        : rooms.flatMap((r, i) => {
            const lv =
              multi && r.level !== rooms[i - 1]?.level
                ? levels.find((x) => x.id === r.level)
                : undefined;
            const header = lv ? (
              <button
                key={`lv-${lv.id}`}
                type="button"
                className="rail-level"
                onClick={() => setActiveLevel(lv.id)}
                title={`Show ${lv.name}`}
              >
                <span>{lv.name}</span>
                <small>{`${lv.elevation >= 0 ? '+' : '-'}${Math.abs(lv.elevation).toFixed(2)} m`}</small>
              </button>
            ) : null;
            const item = (
              <RailRow
                key={r.id}
                r={r}
                compact={compact}
                live={compact ? undefined : live[r.id]}
                states={states}
                isOpen={openRooms.has(r.id)}
                isFocused={focusRoom === r.id}
                isIsolated={isolated === r.id}
              />
            );
            return header ? [header, item] : [item];
          })}
    </nav>
  );
}
