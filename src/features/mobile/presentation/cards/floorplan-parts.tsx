'use client';
import { CornersOutIcon, MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { memo, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { lightColor, type Dot } from '@/features/mobile/domain/mobile-floorplan.utils';
import { domainOf, isLit, nameOf } from '@/features/mobile/domain/mobile-view.utils';
import { tapFor } from '@/features/mobile/application/tap-for.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Level } from '@/features/plans/domain/plan.model';

/** Where a label or dot sits: a plan point (metres), drawn at one size whatever the zoom (the stage keeps `--k` current). */
export const stay = (x: number, y: number): CSSProperties => ({
  transform: `translate(${x}px, ${y}px) scale(calc(1 / var(--k)))`,
});

const press = (run: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    run();
  }
};

/** The level buttons, top storey first like a lift panel. */
export function LevelPills({
  levels,
  active,
  onPick,
}: {
  levels: Level[];
  active: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="mvf-levels" role="group" aria-label="Floor">
      {[...levels].reverse().map((l) => (
        <button
          key={l.id}
          type="button"
          className="mvf-level"
          aria-pressed={l.id === active}
          onClick={() => onPick(l.id)}
        >
          {l.name}
        </button>
      ))}
    </div>
  );
}

/** Zoom in, zoom out, show everything: the same as pinching, for a keyboard or a screen reader. */
export function ZoomButtons({
  zoomed,
  onIn,
  onOut,
  onFit,
}: {
  zoomed: boolean;
  onIn: () => void;
  onOut: () => void;
  onFit: () => void;
}) {
  const btn = (label: string, run: () => void, icon: ReactNode, off = false) => (
    <button type="button" className="mvf-zoom" aria-label={label} disabled={off} onClick={run}>
      {icon}
    </button>
  );
  return (
    <div className="mvf-zooms">
      {btn('Zoom in', onIn, <PlusIcon size={18} aria-hidden />)}
      {btn('Zoom out', onOut, <MinusIcon size={18} aria-hidden />, !zoomed)}
      {btn('Show the whole plan', onFit, <CornersOutIcon size={18} aria-hidden />, !zoomed)}
    </div>
  );
}

/** The name of a room and its readings, drawn over it. A button that opens the room when `onOpen` is given. */
export function RoomChip({
  x,
  y,
  room,
  name,
  reading,
  onOpen,
}: {
  x: number;
  y: number;
  /** the room's own name, for screen readers even when the chip is too small to show it */
  room: string;
  name?: string;
  reading?: string;
  onOpen?: () => void;
}) {
  const width = Math.max(64, (name?.length ?? 0) * 6.6 + 18);
  const body = (
    <>
      {onOpen && (
        <rect className="mvf-chip-hit" x={-width / 2} y={-22} width={width} height={44} rx={10} />
      )}
      {name && (
        <text className="mvf-name" y={reading ? -2 : 4}>
          {name}
        </text>
      )}
      {reading && (
        <text className="mvf-read" y={name ? 12 : 4}>
          {reading}
        </text>
      )}
    </>
  );
  return onOpen ? (
    <g
      className="mvf-chip"
      style={stay(x, y)}
      role="button"
      tabIndex={0}
      aria-label={`Open ${room}${reading ? `. ${reading}` : ''}`}
      onClick={onOpen}
      onKeyDown={press(onOpen)}
    >
      {body}
    </g>
  ) : (
    <g className="mvf-chip" style={stay(x, y)} aria-hidden="true">
      {body}
    </g>
  );
}

/** One device on the plan: it does what its tile does when tapped, and glows when it is on. Redrawn only when its own state changes. */
export const DeviceDot = memo(function DeviceDot({
  dot,
  st,
  live,
  openDevice,
}: {
  dot: Dot;
  st: HAState | undefined;
  /** false in the configurator's preview: nothing may be sent or opened */
  live: boolean;
  openDevice: (entity: string) => void;
}) {
  const lit = isLit(st);
  const style = {
    ...stay(dot.x, dot.y),
    ...(lit && domainOf(dot.entity) === 'light' ? { '--dc': lightColor(st) } : null),
  } as CSSProperties;
  const body = (
    <>
      {lit && <circle className="mvf-halo" r={15} />}
      <circle className="mvf-dotbg" r={6.5} />
      {live && <circle className="mvf-hit" />}
    </>
  );
  if (!live)
    return (
      <g
        className="mvf-dot"
        data-lit={lit ? '1' : undefined}
        style={style}
        role="img"
        aria-label={nameOf(dot.entity, st ? { [dot.entity]: st } : {})}
      >
        {body}
      </g>
    );
  const tap = tapFor(dot.entity, st, openDevice);
  return (
    <g
      className="mvf-dot"
      data-lit={lit ? '1' : undefined}
      style={style}
      role="button"
      tabIndex={0}
      aria-label={tap.label}
      onClick={tap.run}
      onKeyDown={press(tap.run)}
    >
      {body}
    </g>
  );
});
