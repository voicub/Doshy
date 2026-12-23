import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { LINE } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { ACCENT, HALO, MONO } from '@/features/plan-editor/domain/plan-style.utils';

/** The front bar is this share of the footprint's width, as thick as this many metres. */
const BAR_SHARE = 0.7;
const BAR_M = 0.05;

/**
 * A rack seen from above in the plan: a plain footprint (it is furniture, not cut concrete), a thick bar along its front edge (+z of the item's own frame, the side the
 * equipment faces) and its name with the rack units (`Rack 12U`) upright at the centre. Equipment is not drawn: the rack stands for it.
 */
export function RackMark({ it, def }: { it: Item; def: Def }) {
  const u = def.rack?.u ?? 0;
  const size = Math.min(0.2, it.w * 0.3, it.d * 0.3);
  const name = it.gear?.label || def.label;
  return (
    <>
      <g transform={`translate(${it.x} ${it.y}) rotate(${it.rot})`}>
        <rect
          x={-it.w / 2}
          y={-it.d / 2}
          width={it.w}
          height={it.d}
          fill="none"
          stroke={LINE}
          strokeWidth={0.02}
        />
        <rect
          x={(-it.w * BAR_SHARE) / 2}
          y={it.d / 2 - BAR_M}
          width={it.w * BAR_SHARE}
          height={BAR_M}
          fill={ACCENT}
          stroke="none"
        />
      </g>
      <text
        x={it.x}
        y={it.y + size * 0.35}
        fontSize={size}
        textAnchor="middle"
        fill="var(--text)"
        pointerEvents="none"
        style={{ ...MONO, ...HALO, strokeWidth: size * 0.35 }}
      >
        {u ? `${name} ${u}U` : name}
      </text>
    </>
  );
}
