'use client';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { LightbulbIcon } from '@phosphor-icons/react';
import {
  DRAG_SLOP,
  LONG_PRESS_MS,
  dragPct,
  rgbVar,
  type Orb,
} from '@/features/mobile/domain/mobile-orb.utils';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import './mobile-orbs.css';

const COMMIT_MS = 350;

type Props = {
  name: string;
  sub?: string;
  orb: Orb;
  /** screen reader sentence for the main button */
  label: string;
  gone?: boolean;
  onToggle: () => void;
  /** a vertical drag (or the hidden slider) asks for this brightness 1..100; absent = this orb cannot dim */
  onDim?: (pct: number) => void;
  /** a long press */
  onLong?: () => void;
};

/**
 * One glowing orb: its colour is the light's colour, its glow the brightness. Tap switches it, a vertical drag dims it (the number shows while you drag and one
 * request goes out when the finger rests), a long press opens the device card. A hidden slider gives a keyboard or screen reader the same dimming.
 */
export default function OrbButton({ name, sub, orb, label, gone, onToggle, onDim, onLong }: Props) {
  const { preview } = useMobile();
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef(0);
  const commit = useRef(0);
  const gesture = useRef<{
    x: number;
    y: number;
    start: number;
    at: number;
    mode: 'press' | 'drag' | 'long';
  } | null>(null);
  const suppress = useRef(false);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(commit.current);
    },
    [],
  );
  const live = orb.on ? Math.round(orb.level * 100) : 0;
  const shown = draft ?? live;
  const level = draft !== null ? draft / 100 : orb.level;
  const lit = draft !== null || orb.on;
  const off = preview || gone;

  const send = (pct: number, now: boolean) => {
    setDraft(pct);
    clearTimeout(commit.current);
    const go = () => {
      onDim?.(pct);
      setDraft(null);
    };
    if (now) go();
    else commit.current = window.setTimeout(go, COMMIT_MS);
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (off || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      start: orb.on ? live : 1,
      at: e.timeStamp,
      mode: 'press',
    };
    suppress.current = false;
    if (onLong)
      timer.current = window.setTimeout(() => {
        if (gesture.current?.mode !== 'press') return;
        gesture.current.mode = 'long';
        suppress.current = true;
        onLong();
      }, LONG_PRESS_MS);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || !onDim || g.mode === 'long') return;
    const dy = e.clientY - g.y;
    if (g.mode === 'press' && Math.hypot(e.clientX - g.x, dy) >= DRAG_SLOP) {
      g.mode = 'drag';
      suppress.current = true;
      clearTimeout(timer.current);
    }
    if (g.mode === 'drag') send(dragPct(g.start, dy), false);
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    clearTimeout(timer.current);
    const g = gesture.current;
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    if (g?.mode === 'drag') send(dragPct(g.start, e.clientY - g.y), true);
  };
  const click = (e: MouseEvent) => {
    if (suppress.current) {
      suppress.current = false;
      e.preventDefault();
      return;
    }
    onToggle();
  };

  return (
    <div
      className="mvl"
      data-on={lit ? '1' : undefined}
      data-gone={gone ? '1' : undefined}
      data-drag={draft !== null ? '1' : undefined}
      style={{ '--l-rgb': rgbVar(orb.rgb), '--l-level': level.toFixed(2) } as CSSProperties}
    >
      <button
        type="button"
        className="mvl-orb"
        aria-label={label}
        aria-pressed={orb.on}
        disabled={off}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={click}
        onContextMenu={(e) => onLong && e.preventDefault()}
      >
        <LightbulbIcon size={26} weight={lit ? 'fill' : 'regular'} aria-hidden />
      </button>
      {onDim && (
        <input
          className="mv-sr"
          type="range"
          min={1}
          max={100}
          value={Math.max(1, shown)}
          disabled={off}
          aria-label={`Brightness of ${name}`}
          aria-valuetext={`${shown}%`}
          onChange={(e) => send(Number(e.target.value), false)}
        />
      )}
      <span className="mvl-name">{name}</span>
      <small className="mvl-sub">{lit ? `${shown}%` : (sub ?? 'Off')}</small>
    </div>
  );
}
