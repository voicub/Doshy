'use client';
import { DotsThreeIcon } from '@phosphor-icons/react';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useMobile } from './mobile-card.context';

const LONG_MS = 500;

/** Tap plus long press: a long press opens the device card (the "..." button is the same thing for a keyboard or a screen reader). */
export function usePress(onTap?: () => void, onLong?: () => void) {
  const timer = useRef(0);
  const long = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return {
    onPointerDown: () => {
      long.current = false;
      if (onLong)
        timer.current = window.setTimeout(() => {
          long.current = true;
          onLong();
        }, LONG_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick: (e: MouseEvent) => {
      if (long.current) {
        long.current = false;
        e.preventDefault();
        return;
      }
      onTap?.();
    },
    onContextMenu: (e: MouseEvent) => {
      if (onLong) e.preventDefault();
    },
  };
}

type TileProps = {
  icon: ReactNode;
  name: string;
  /** the state in words */
  sub?: string;
  /** a reading shown big (a sensor's value) */
  value?: string;
  on?: boolean;
  /** Home Assistant lost it or it is unavailable */
  gone?: boolean;
  /** screen reader sentence for the main button */
  label: string;
  onTap?: () => void;
  onDetails?: () => void;
  children?: ReactNode;
};

/** One device: the whole tile is the main button (tap = the obvious thing), "..." opens its card. */
export function Tile({
  icon,
  name,
  sub,
  value,
  on,
  gone,
  label,
  onTap,
  onDetails,
  children,
}: TileProps) {
  const { preview } = useMobile();
  const press = usePress(preview ? undefined : onTap, preview ? undefined : onDetails);
  const body = (
    <>
      <span className="mv-ico" aria-hidden>
        {icon}
      </span>
      <span className="mv-txt">
        <b>{name}</b>
        {value && <strong className="mv-val">{value}</strong>}
        {sub && <small>{sub}</small>}
      </span>
    </>
  );
  return (
    <div
      className="mv-tile"
      data-on={on ? '1' : undefined}
      data-gone={gone ? '1' : undefined}
      data-big={value ? '1' : undefined}
    >
      {onTap && !gone ? (
        <button type="button" className="mv-main" aria-label={label} {...press}>
          {body}
        </button>
      ) : (
        <div className="mv-main" role="group" aria-label={label}>
          {body}
        </div>
      )}
      {onDetails && !gone && (
        <button type="button" className="mv-more" aria-label={`${name}: more`} onClick={onDetails}>
          <DotsThreeIcon size={18} weight="bold" />
        </button>
      )}
      {children}
    </div>
  );
}

/** The tiles of a card: as many per row as fit the card (a card one column wide holds one), or one per row as a list. `wide` tiles (pictures) are bigger. */
export function Tiles({
  list,
  wide,
  children,
}: {
  list?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mv-tiles" data-n={list ? 1 : undefined} data-wide={wide ? '1' : undefined}>
      {children}
    </div>
  );
}

/** The sentence a card says when it has nothing to show. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="mv-empty">{children}</p>;
}

/** Under a card that picked its own sensors because none were chosen. */
export function AutoNote() {
  return <p className="mv-auto">Auto: change in the editor</p>;
}

/** A range input that shows the drag at once and sends once the finger rests (so a drag is one request, not fifty). */
export function Slider({
  value,
  label,
  min = 1,
  max = 100,
  onCommit,
  unit = '%',
}: {
  value: number;
  label: string;
  min?: number;
  max?: number;
  onCommit: (v: number) => void;
  unit?: string;
}) {
  const { preview } = useMobile();
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = draft ?? value;
  return (
    <label className="mv-slider">
      <span className="mv-sr">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={shown}
        disabled={preview}
        aria-valuetext={`${shown}${unit}`}
        style={{ '--mv-fill': `${((shown - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => {
          const v = Number(e.target.value);
          setDraft(v);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            onCommit(v);
            setDraft(null);
          }, 450);
        }}
      />
    </label>
  );
}
