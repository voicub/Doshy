'use client';
import { memo, type PointerEvent } from 'react';
import { ledClass, type Chip, type RackStatus } from '@/features/racks/domain/rack-readout.utils';
import {
  chipsThatFit,
  charsIn,
  fitText,
  railW,
  railX,
  rowTop,
  type ElevationDevice,
  type Grid,
} from '@/features/racks/domain/rack-elevation.utils';
import { gearName, uRange } from '@/features/racks/domain/rack-names.utils';
import { ROLE_ICON } from './rack-role-icon.utils';

const STATUS_WORD: Record<RackStatus, string> = {
  on: 'on',
  off: 'off',
  problem: 'needs attention',
  unknown: 'status unknown',
};
const PAD = 6;
const ICON = 14;
const GRIP_W = 34;

type Props = {
  d: ElevationDevice;
  grid: Grid;
  status: RackStatus;
  chips: readonly Chip[];
  selected: boolean;
  /** The one device a Tab reaches (roving tabindex). */
  tab: boolean;
  editable: boolean;
  /** Drag offset in pixels while this device is being dragged, else 0. */
  dy: number;
  dragging: boolean;
  onBegin: (e: PointerEvent<SVGElement>, d: ElevationDevice, fromGrip: boolean) => void;
  onTap: (id: string) => void;
};

/** The status LED: a dot, hollow when off, dashed when unknown; a triangle when it needs attention, so the state is told by shape as well as colour. */
function Led({ status, x, y }: { status: RackStatus; x: number; y: number }) {
  const cls = `rk-led ${ledClass(status)}`;
  if (status === 'problem')
    return (
      <polygon
        className={cls}
        points={`${x},${y - 4.5} ${x + 4.5},${y + 3.5} ${x - 4.5},${y + 3.5}`}
      />
    );
  return <circle className={cls} cx={x} cy={y} r={3.5} />;
}

/** One piece of equipment in the elevation: its rectangle, kind icon, name, status LED and up to three live readout chips (below the name on a tall piece, beside it when there is room). */
function RackElevationDevice({
  d,
  grid,
  status,
  chips,
  selected,
  tab,
  editable,
  dy,
  dragging,
  onBegin,
  onTap,
}: Props) {
  const rx = railX(grid);
  const rw = railW(grid);
  const x = rx + d.cols.x * rw + 1;
  const w = d.cols.w * rw - 2;
  const y = rowTop(grid, d.u, d.n) + 0.5;
  const h = d.n * grid.rowPx - 1;
  const name = gearName(d.item);
  const Icon = ROLE_ICON[d.def.gear.role];
  const tall = d.n >= 2;
  const nameChars = charsIn(w - PAD * 2 - ICON - 6 - 16);
  const sideRoom = w - PAD * 2 - ICON - 6 - 16 - (Math.min(name.length, 14) * 6.2 + 8);
  const sideTexts = chips.map((c) => c.text);
  const sideCount = !tall && !d.half ? chipsThatFit(sideTexts, sideRoom) : 0;
  const rowTexts = tall ? chips.map((c) => `${c.label} ${c.text}`) : [];
  const rowCount = tall ? chipsThatFit(rowTexts, w - PAD * 2 - ICON - 6) : 0;
  const label = `${name}, ${uRange(d.u, d.n)}, ${STATUS_WORD[status]}${chips.length ? `, ${chips.map((c) => `${c.label} ${c.text}`).join(', ')}` : ''}`;
  const cy = tall ? y + 12 : y + h / 2;
  let sideX = x + w - 18;
  return (
    <g
      className="rk-dev"
      data-sel={selected ? '' : undefined}
      data-drag={dragging ? '' : undefined}
      data-status={status}
      data-rk-id={d.item.id}
      role="option"
      aria-selected={selected}
      aria-label={label}
      tabIndex={tab ? 0 : -1}
      transform={dy ? `translate(0 ${dy})` : undefined}
      onPointerDown={(e) => onBegin(e, d, false)}
      onClick={() => onTap(d.item.id)}
    >
      <rect className="rk-dev-body" x={x} y={y} width={w} height={h} rx={2} />
      <rect className="rk-dev-edge" x={x} y={y} width={3} height={h} />
      <Icon
        className="rk-dev-icon"
        x={x + PAD + 2}
        y={cy - ICON / 2}
        width={ICON}
        height={ICON}
        aria-hidden
      />
      <text className="rk-dev-name" x={x + PAD + ICON + 8} y={cy + 4}>
        {fitText(name, nameChars)}
      </text>
      <Led status={status} x={x + w - 10} y={cy} />
      {sideTexts.slice(0, sideCount).map((t, k) => {
        const c = chips[k];
        sideX -= t.length * 6.2 + 12;
        return (
          <text key={c.id} className={`rk-chip is-${c.level}`} x={sideX} y={cy + 4}>
            {t}
          </text>
        );
      })}
      {rowTexts.slice(0, rowCount).map((t, k) => {
        const at =
          x + PAD + ICON + 8 + rowTexts.slice(0, k).reduce((a, s) => a + s.length * 6.2 + 14, 0);
        return (
          <text key={chips[k].id} className={`rk-chip is-${chips[k].level}`} x={at} y={y + 12 + 15}>
            {t}
          </text>
        );
      })}
      {selected && editable && (
        <g
          className="rk-grip"
          onPointerDown={(e) => {
            e.stopPropagation();
            onBegin(e, d, true);
          }}
        >
          <rect x={x + w - GRIP_W - 18} y={y} width={GRIP_W} height={h} />
          <path
            d={`M${x + w - 30} ${cy - 4}h12M${x + w - 30} ${cy}h12M${x + w - 30} ${cy + 4}h12`}
          />
        </g>
      )}
    </g>
  );
}

export default memo(RackElevationDevice);
