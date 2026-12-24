'use client';
import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Item } from '@/features/plans/domain/plan.model';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { useRackKeys } from '@/features/racks/application/use-rack-panel-keys';
import { useRackDrag } from '@/features/racks/application/use-rack-panel-drag';
import type { DeviceLive } from '@/features/racks/application/use-rack-panel';
import {
  elevationOf,
  gridOf,
  railW,
  railX,
  rowTop,
  colsOf,
  type ElevationGap,
  type ElevationStrip,
  type Grid,
} from '@/features/racks/domain/rack-elevation.utils';
import type { Face } from '@/features/racks/domain/rack-fit.utils';
import { gearName, uRange } from '@/features/racks/domain/rack-names.utils';
import { ROLE_ICON } from './rack-role-icon.utils';
import RackElevationDevice from './rack-elevation-device';
import './rack-elevation.css';

const IDLE: DeviceLive = { status: 'unknown', chips: [], stopped: 0 };

/** The frame: posts, the rail opening, a ruler of U numbers on both sides counted from the bottom, and a hairline between rows. */
function Frame({ grid }: { grid: Grid }) {
  const rx = railX(grid);
  const rw = railW(grid);
  const rows = Array.from({ length: grid.cap }, (_, k) => k + 1);
  const bodyX = grid.ruler;
  return (
    <g aria-hidden>
      <rect
        className="rk-post"
        x={bodyX}
        y={grid.padTop - 4}
        width={grid.width - 2 * grid.ruler}
        height={grid.cap * grid.rowPx + 8}
        rx={2}
      />
      <rect className="rk-rail" x={rx} y={grid.padTop} width={rw} height={grid.cap * grid.rowPx} />
      {rows.map((u) => {
        const y = rowTop(grid, u);
        return (
          <g key={u}>
            {u > 1 && (
              <line
                className="rk-row"
                x1={rx}
                x2={rx + rw}
                y1={y + grid.rowPx}
                y2={y + grid.rowPx}
              />
            )}
            <text className="rk-num" x={grid.ruler - 5} y={y + grid.rowPx / 2 + 4} textAnchor="end">
              {u}
            </text>
            <text className="rk-num" x={grid.width - grid.ruler + 5} y={y + grid.rowPx / 2 + 4}>
              {u}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** A free run of rows: dashed, with a plus. A press asks the picker for what fits it. */
function Gap({
  g,
  grid,
  editable,
  onAdd,
}: {
  g: ElevationGap;
  grid: Grid;
  editable: boolean;
  onAdd: (g: ElevationGap) => void;
}) {
  const rx = railX(grid);
  const rw = railW(grid);
  const x = rx + g.cols.x * rw + 1;
  const w = g.cols.w * rw - 2;
  const y = rowTop(grid, g.u, g.n) + 0.5;
  const h = g.n * grid.rowPx - 1;
  const half = g.cols.w < 1;
  const text = `${g.n}U free${half ? ', half width' : ''}`;
  return (
    <g
      className="rk-gap"
      role="button"
      aria-disabled={!editable}
      aria-label={`${text}, ${uRange(g.u, g.n)}. Add equipment`}
      tabIndex={editable ? 0 : -1}
      onClick={() => editable && onAdd(g)}
      onKeyDown={(e: KeyboardEvent) => {
        if (editable && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onAdd(g);
        }
      }}
    >
      <rect className="rk-gap-box" x={x} y={y} width={w} height={h} rx={2} />
      <path
        className="rk-plus"
        d={`M${x + 10} ${y + Math.min(h, grid.rowPx) / 2}h8M${x + 14} ${y + Math.min(h, grid.rowPx) / 2 - 4}v8`}
      />
      <text className="rk-gap-text" x={x + 24} y={y + Math.min(h, grid.rowPx) / 2 + 4}>
        {w > 120 ? text : `${g.n}U`}
      </text>
    </g>
  );
}

/** A 0U strip (a vertical PDU) beside the rails. */
function Strip({
  s,
  grid,
  selected,
  onSelect,
}: {
  s: ElevationStrip;
  grid: Grid;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const Icon = ROLE_ICON[s.def.gear.role];
  const left = s.side === 'left';
  const x = left ? grid.ruler + 2 : grid.width - grid.ruler - 12;
  return (
    <g
      className="rk-strip"
      data-rk-id={s.item.id}
      data-sel={selected ? '' : undefined}
      role="button"
      tabIndex={0}
      aria-label={`${gearName(s.item)}, vertical strip, ${left ? 'left' : 'right'} side`}
      onClick={() => onSelect(s.item.id)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onSelect(s.item.id);
      }}
    >
      <rect
        className="rk-strip-body"
        x={x}
        y={grid.padTop}
        width={10}
        height={grid.cap * grid.rowPx}
        rx={2}
      />
      <Icon
        className="rk-strip-icon"
        x={x - 1}
        y={grid.padTop + 4}
        width={12}
        height={12}
        aria-hidden
      />
    </g>
  );
}

type Props = {
  rack: Item;
  items: readonly Item[];
  face: Face;
  live: ReadonlyMap<string, DeviceLive>;
  editable: boolean;
  coarse: boolean;
  selected: string | null;
  say: (text: string, undo?: boolean) => void;
  onAdd: (g: ElevationGap) => void;
};

/**
 * The rack seen from the front or the rear, drawn to scale in SVG: a ruler of U numbers, every piece as a rectangle of its height, free runs as dashed plus slots, 0U strips on the sides.
 * It is a listbox (roving tabindex): click, tap or `[` and `]` select, arrow up and down move the selected piece one U, Delete removes it. A mouse drags a piece to another U with a
 * live green or red outline; a finger drags from the grip of the selected piece (a drag on its body scrolls the list).
 */
export default function RackElevation({
  rack,
  items,
  face,
  live,
  editable,
  coarse,
  selected,
  say,
  onAdd,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const el = useMemo(() => elevationOf(rack, items, face), [rack, items, face]);
  const grid = useMemo(() => gridOf(el?.spec.u ?? 0, coarse), [el?.spec.u, coarse]);
  const devices = useMemo(
    () => [...(el?.devices ?? [])].sort((a, b) => b.u - a.u || a.slot - b.slot),
    [el],
  );
  const { drag, begin, onPointerMove, onPointerUp, onPointerCancel } = useRackDrag({
    svg,
    grid,
    rack,
    items,
    editable,
    say,
  });
  const focusItem = (id: string) =>
    requestAnimationFrame(() =>
      svg.current?.querySelector<SVGElement>(`[data-rk-id="${CSS.escape(id)}"]`)?.focus(),
    );
  const onKeyDown = useRackKeys({ rack, devices, editable, say, focusItem });
  if (!el) return null;
  const select = (id: string) => useRackUi.getState().select(id);
  const tabId = devices.find((d) => d.item.id === selected)?.item.id ?? devices[0]?.item.id;
  const target = drag?.moving ? drag.target : null;
  const dragged = drag?.moving ? devices.find((d) => d.item.id === drag.id) : undefined;
  const dropCols =
    target && dragged ? colsOf(el.spec, dragged.def.gear, target.mount.slot ?? 0, face) : undefined;
  return (
    <div className="rk-el">
      <svg
        ref={svg}
        className="rk-svg"
        viewBox={`0 0 ${grid.width} ${grid.height}`}
        style={{ maxWidth: grid.width }}
        role="group"
        aria-label={`Rack ${face} view, ${grid.cap} units, counted from the bottom`}
        data-dragging={drag?.moving ? '' : undefined}
        onPointerMove={onPointerMove}
        onPointerUp={(e: PointerEvent<SVGSVGElement>) => onPointerUp(e)}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
      >
        <Frame grid={grid} />
        {el.strips.map((s) => (
          <Strip
            key={s.item.id}
            s={s}
            grid={grid}
            selected={selected === s.item.id}
            onSelect={select}
          />
        ))}
        {el.gaps.map((g) => (
          <Gap key={`${g.u}:${g.mask}`} g={g} grid={grid} editable={editable} onAdd={onAdd} />
        ))}
        <g role="listbox" aria-label="Equipment" aria-orientation="vertical">
          {devices.map((d) => {
            const l = live.get(d.item.id) ?? IDLE;
            const moving = dragged?.item.id === d.item.id;
            const top = rowTop(grid, d.u, d.n);
            const dy =
              moving && drag
                ? Math.min(
                    Math.max(drag.y - drag.startY, grid.padTop - top),
                    grid.padTop + grid.cap * grid.rowPx - top - d.n * grid.rowPx,
                  )
                : 0;
            return (
              <RackElevationDevice
                key={d.item.id}
                d={d}
                grid={grid}
                status={l.status}
                chips={l.chips}
                stopped={l.stopped}
                selected={selected === d.item.id}
                tab={tabId === d.item.id}
                editable={editable}
                dy={dy}
                dragging={moving}
                onBegin={begin}
                onTap={select}
              />
            );
          })}
        </g>
        {target && dragged && dropCols && (
          <rect
            className={`rk-drop ${target.fit.ok ? 'is-ok' : 'is-bad'}`}
            x={railX(grid) + dropCols.x * railW(grid) + 1}
            y={rowTop(grid, target.mount.u, dragged.n) + 0.5}
            width={dropCols.w * railW(grid) - 2}
            height={dragged.n * grid.rowPx - 1}
            rx={2}
          />
        )}
      </svg>
    </div>
  );
}
