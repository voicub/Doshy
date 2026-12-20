'use client';
import { FanIcon } from '@phosphor-icons/react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { useKnobs } from '@/core/lib/quality.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useStore } from '@/features/plans/application/plans.store';
import { useRoomFan, type RoomFanControl } from '@/features/plans/application/use-room-fan';
import type { Room } from '@/features/plans/domain/plan.model';
import type { RoomFanState } from '@/features/plans/domain/room-fans.utils';
import './room-fan-button.css';

/** How long a press lasts before it opens the list of a room's several fans instead of switching them all. */
const LONG_PRESS_MS = 450;

/** Where the control sits: on the room chip in the scene, in a row of the rooms rail, or in the Room bar (where it carries a word). */
export type FanVariant = 'chip' | 'rail' | 'bar';

const stateOf = (s: RoomFanState): 'on' | 'off' | 'unavailable' =>
  s.available === 0 ? 'unavailable' : s.on > 0 ? 'on' : 'off';

/** "on", "on 60%", "off", "1 of 2 on", "unavailable": the short word the Room bar shows. */
function wordOf(s: RoomFanState): string {
  if (s.available === 0) return 'unavailable';
  const speed = s.on && s.speedPct !== undefined ? ` ${s.speedPct}%` : '';
  if (s.total === 1) return s.on ? `on${speed}` : 'off';
  return `${s.on} of ${s.total} on${speed}`;
}

/** The small list of a room's fans, one switch each, for a room that has several. */
function FanList({ room, fan, onClose }: { room: Room; fan: RoomFanControl; onClose: () => void }) {
  const states = useStore((s) => s.states);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="fan-pop" role="group" aria-label={`${room.name} fans`}>
      {fan.ids.map((id, i) => {
        const st = states[id];
        const gone = !st || st.state === 'unavailable' || st.state === 'unknown';
        const on = st?.state === 'on';
        const pct = st?.attributes.percentage;
        return (
          <button
            key={id}
            ref={i === 0 ? first : undefined}
            type="button"
            className="fan-pop-row"
            aria-pressed={on}
            disabled={fan.readOnly || gone}
            onClick={() => {
              fan.toggleOne(id);
              onClose();
            }}
          >
            <span className="fan-pop-name">{st?.attributes.friendly_name ?? id}</span>
            <span className="fan-pop-state" data-on={on ? '' : undefined}>
              {gone
                ? 'Unavailable'
                : on
                  ? typeof pct === 'number'
                    ? `On ${Math.round(pct)}%`
                    : 'On'
                  : 'Off'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The fan of a room: a glyph button with the room's fan state (brass when a fan is on, the glyph turning at Balanced and above unless the person asked for less motion).
 * One tap switches the room's fans; a room with several also opens a list of them on a long press, a right click or Shift and click. Renders nothing for a room without a fan.
 * It is disabled while a history replay shows, and for a fan that does not answer.
 */
export default function RoomFanButton({ room, variant }: { room: Room; variant: FanVariant }) {
  const fan = useRoomFan(room);
  const k = useKnobs();
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const longed = useRef(false);
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!fan) return null;
  const several = fan.ids.length > 1 && variant !== 'rail';
  const state = stateOf(fan.state);
  const stop = () => window.clearTimeout(timer.current);
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (!several || e.button > 0) return;
    longed.current = false;
    timer.current = window.setTimeout(() => {
      longed.current = true;
      setOpen(true);
    }, LONG_PRESS_MS);
  };
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (longed.current) {
      longed.current = false;
      return;
    }
    if (several && e.shiftKey) setOpen(true);
    else fan.toggleAll();
  };
  const keys = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
  };

  return (
    <span ref={wrap} className={`fan-wrap fan-${variant}`} onKeyDown={keys}>
      <button
        type="button"
        className="fan-btn"
        data-state={state}
        data-spin={state === 'on' && k.ambient && !still ? '' : undefined}
        aria-pressed={state === 'on'}
        aria-label={fan.label}
        aria-haspopup={several ? 'true' : undefined}
        aria-expanded={several ? open : undefined}
        title={several ? `${fan.label} Press and hold for each fan.` : fan.label}
        disabled={fan.readOnly || state === 'unavailable'}
        onPointerDown={down}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => {
          if (!several) return;
          e.preventDefault();
          setOpen(true);
        }}
        onClick={click}
      >
        <FanIcon className="fan-glyph" size={variant === 'rail' ? 14 : 16} aria-hidden />
        {variant === 'bar' && <span className="fan-word">{`Fan ${wordOf(fan.state)}`}</span>}
      </button>
      {open && several && <FanList room={room} fan={fan} onClose={() => setOpen(false)} />}
    </span>
  );
}
