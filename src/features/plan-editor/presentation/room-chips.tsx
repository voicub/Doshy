'use client';
import { ArrowsOutCardinalIcon } from '@phosphor-icons/react';
import type { PointerEvent as RPE } from 'react';
import type { Plan, Room, Sel } from '@/features/plans/domain/plan.model';
import { areaLabel } from './axis-tags';
import { hitOf } from '@/features/plan-editor/domain/hit.utils';
import { ACCENT, CYAN_LINE, INK, MONO } from '@/features/plan-editor/domain/plan-style.utils';
import { useRoomAround } from '@/features/measure/application/use-room-around';
import { isSelected, LABEL, haloOf, sizeText } from './editor-layer-shared';
import type { Scale } from './editor-layer-shared';

type ChipProps = Scale & {
  plan: Plan;
  sel: Sel;
  tool: string;
  tiny: boolean;
  showDims: boolean;
  touch: number;
  onGrab: (e: RPE, r: Room) => void;
};

/** Each room's name and size, with a move handle at its top-left corner. Threshold floor strips stay drawn and selectable, without a chip or handle. */
export function RoomChips({ plan, sel, tool, tiny, showDims, u, px, touch, onGrab }: ChipProps) {
  const halo = haloOf(u);
  const around = useRoomAround(); // "Show room areas": the way round joins the area in each room's label
  return plan.rooms
    .filter((r) => !(r.parent && r.w * r.h < 0.5))
    .map((r) => {
      const on = isSelected(sel, 'room', r.id);
      const s = 22 * px * touch; // the room's move handle: a square at its top-left corner, with the name beside it
      const hx = r.x + 6 * px;
      const hy = r.y + 6 * px;
      const hit = hitOf(s, px, touch);
      const grip = tool === 'select' && (!tiny || on); // on a small screen only the selected room shows its move handle: the rest stays readable
      const lx = grip ? hx + s + 8 * px : r.x + 0.2 * u;
      const [y1, y2] = tiny ? [hy + 0.16 * u, hy + 0.4 * u] : [hy + 10 * px, hy + 22 * px]; // type size follows u on a small screen
      return (
        <g key={r.id}>
          <g pointerEvents="none">
            <text
              x={lx}
              y={y1}
              fontSize={(tiny ? 0.2 : 0.26) * u}
              fill={LABEL}
              style={{
                ...MONO,
                textTransform: 'uppercase',
                letterSpacing: tiny ? '0.06em' : '0.14em',
                ...halo,
              }}
            >
              {r.name}
            </text>
            {(!tiny || showDims || on || around(plan, r)) && (
              <text
                x={lx}
                y={y2}
                fontSize={(tiny ? 0.2 : 0.21) * u}
                fill={ACCENT}
                style={{ ...MONO, ...halo }}
              >{`${sizeText(r.w, r.h)}  ${areaLabel(plan, r)}`}</text>
            )}
            {around(plan, r) && (
              <text
                x={lx}
                y={y2 + (y2 - y1)}
                fontSize={(tiny ? 0.2 : 0.21) * u}
                fill={ACCENT}
                style={{ ...MONO, ...halo }}
              >
                {around(plan, r)}
              </text>
            )}
          </g>
          {grip && (
            <g onPointerDown={(e) => onGrab(e, r)} style={{ cursor: 'move' }}>
              <title>Move room with its walls and furniture (Alt: floor only)</title>
              <rect
                x={hx + s / 2 - hit / 2}
                y={hy + s / 2 - hit / 2}
                width={hit}
                height={hit}
                fill="transparent"
              />
              <rect
                x={hx}
                y={hy}
                width={s}
                height={s}
                fill={INK}
                fillOpacity={0.9}
                stroke={on ? ACCENT : CYAN_LINE}
                strokeWidth={px}
              />
              <g
                transform={`translate(${hx + 4 * px} ${hy + 4 * px}) scale(${(14 * px) / 256})`}
                pointerEvents="none"
              >
                <ArrowsOutCardinalIcon size={256} color={ACCENT} weight="bold" />
              </g>
            </g>
          )}
        </g>
      );
    });
}
