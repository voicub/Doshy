'use client';
import { MinusIcon, PlusIcon } from '@phosphor-icons/react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { snapTarget } from '@/features/appliances/domain/climate.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  dialAngle,
  dialFraction,
  dialFractionAt,
  dialOffset,
} from '@/features/mobile/domain/mobile-dial.utils';
import {
  isGone,
  readingText,
  shortNumber,
  stateWords,
} from '@/features/mobile/domain/mobile-view.utils';
import { sendTarget } from '@/features/mobile/application/mobile-actions.store';
import { useTween } from '@/features/mobile/presentation/motion.context';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import './mobile-ring.css';

const SEND_MS = 700;
const WORDS: Record<string, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  idle: 'Idle',
  off: 'Off',
  drying: 'Drying',
  fan: 'Fan',
};
const TONE: Record<string, string> = { heating: 'warn', cooling: 'info' };

/**
 * The big thermostat: a round dial you drag around (or press - and +, or use the arrow keys). The ring glows warm while the heating runs and cool while it
 * cools; the dot is the room's temperature now. One request goes out when the finger rests, like the small dial.
 */
export default function ThermostatRing({ id, st }: { id: string; st: HAState | undefined }) {
  const { preview, openDevice } = useMobile();
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const a = st?.attributes;
  const name = a?.friendly_name ?? id;
  const gone = isGone(st);
  const target = draft ?? a?.temperature;
  const step = a?.target_temp_step ?? 0.5;
  const unit = a?.temperature_unit ?? '°C';
  const min = a?.min_temp ?? 7;
  const max = a?.max_temp ?? 35;
  const arc = useTween(typeof target === 'number' ? dialFraction(target, min, max) : 0);
  const dot = useTween(
    a?.current_temperature === undefined ? 0 : dialFraction(a.current_temperature, min, max),
  );
  const action = a?.hvac_action ?? (st?.state === 'off' ? 'off' : '');
  const tone = TONE[action] ?? 'accent';
  const can = !preview && !gone && typeof target === 'number';

  const set = (next: number, now: boolean) => {
    const v = snapTarget(next, step, min, max);
    setDraft(v);
    clearTimeout(timer.current);
    const go = () => void sendTarget(id, v).then(() => setDraft(null));
    if (now) go();
    else timer.current = window.setTimeout(go, SEND_MS);
  };
  const fromPointer = (e: PointerEvent): number => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return typeof target === 'number' ? target : min;
    const f = dialFractionAt(r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY);
    return min + f * (max - min);
  };
  const dragging = useRef(false);
  const down = (e: PointerEvent<SVGElement>) => {
    if (!can) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    set(fromPointer(e), false);
  };
  const move = (e: PointerEvent<SVGElement>) =>
    dragging.current && can && set(fromPointer(e), false);
  const up = (e: PointerEvent<SVGElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    if (can) set(fromPointer(e), true);
  };
  const key = (e: KeyboardEvent) => {
    if (!can || typeof target !== 'number') return;
    const by =
      e.key === 'ArrowUp' || e.key === 'ArrowRight'
        ? step
        : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
          ? -step
          : 0;
    if (!by) return;
    e.preventDefault();
    set(target + by, false);
  };

  return (
    <div
      className="mvring"
      data-tone={tone}
      data-gone={gone ? '1' : undefined}
      data-on={st?.state !== 'off' && !gone ? '1' : undefined}
      style={{ '--mvring-f': arc } as CSSProperties}
    >
      <button
        type="button"
        className="mvring-name"
        disabled={preview || gone}
        aria-label={`${name}: ${gone ? stateWords(st) : (readingText(st) ?? 'no reading')}. Open details`}
        onClick={() => openDevice(id)}
      >
        {name}
      </button>
      <div
        ref={box}
        className="mvring-dial"
        role="slider"
        tabIndex={can ? 0 : -1}
        aria-label={`Target temperature of ${name}`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={typeof target === 'number' ? target : undefined}
        aria-valuetext={typeof target === 'number' ? `${shortNumber(target)} ${unit}` : 'No target'}
        aria-disabled={!can}
        onKeyDown={key}
      >
        <i className="mvring-glow" aria-hidden />
        <svg viewBox="0 0 100 100" className="mvring-svg" aria-hidden>
          <circle
            className="mvring-track"
            cx="50"
            cy="50"
            r="42"
            pathLength="100"
            strokeDasharray="75 100"
            transform="rotate(135 50 50)"
          />
          <circle
            className="mvring-fill"
            cx="50"
            cy="50"
            r="42"
            pathLength="100"
            strokeDasharray="75 100"
            strokeDashoffset={dialOffset(arc)}
            transform="rotate(135 50 50)"
          />
          {a?.current_temperature !== undefined && (
            <circle
              className="mvring-now"
              cx="92"
              cy="50"
              r="2.6"
              style={{ transform: `rotate(${dialAngle(dot)}deg)`, transformOrigin: '50px 50px' }}
            />
          )}
          {typeof target === 'number' && (
            <circle
              className="mvring-handle"
              cx="92"
              cy="50"
              r="5.5"
              style={{ transform: `rotate(${dialAngle(arc)}deg)`, transformOrigin: '50px 50px' }}
            />
          )}
          <circle
            className="mvring-hit"
            cx="50"
            cy="50"
            r="40"
            fill="none"
            strokeWidth="26"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </svg>
        <div className="mvring-mid">
          <output aria-live="polite" className="mvring-target">
            {typeof target === 'number'
              ? `${shortNumber(target)}${unit.startsWith('°') ? unit : ` ${unit}`}`
              : '-'}
          </output>
          <small>{gone ? stateWords(st) : `Now ${readingText(st) ?? 'no reading'}`}</small>
          {action && <em>{WORDS[action] ?? action}</em>}
        </div>
      </div>
      {can && (
        <div className="mvring-step" role="group" aria-label={`Target temperature of ${name}`}>
          <button
            type="button"
            className="mv-btn"
            aria-label="Lower the target"
            onClick={() => typeof target === 'number' && set(target - step, false)}
          >
            <MinusIcon size={18} weight="bold" />
          </button>
          <button
            type="button"
            className="mv-btn"
            aria-label="Raise the target"
            onClick={() => typeof target === 'number' && set(target + step, false)}
          >
            <PlusIcon size={18} weight="bold" />
          </button>
        </div>
      )}
    </div>
  );
}
