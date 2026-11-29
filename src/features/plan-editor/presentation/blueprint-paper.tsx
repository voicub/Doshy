import { gridLevels } from '@/features/plan-editor/domain/blueprint.utils';
import type { Frame } from '@/features/plans/domain/plan-view.utils';
import { FloorPatterns, RULE } from './blueprint-patterns';
import { WallHatches } from './wall-hatches';

/**
 * The drawing sheet: millimetre paper that gains finer rulings as you zoom in (5 m, 1 m, 50 cm, 10 cm, 5 cm, 1 cm),
 * plus the hatch patterns for cut walls and floor materials. Everything is defined in plan metres so it zooms with the plan;
 * `px` (metres per screen pixel) keeps hairlines one pixel wide and hatches no denser than the eye can read.
 */
export default function BlueprintPaper({ vb, px }: { vb: Frame; px: number }) {
  const levels = gridLevels(px);
  const hatch = Math.max(0.05, 5 * px); // spacing of the section hatch on cut walls
  return (
    <>
      <defs>
        {levels.map((l, i) => (
          <pattern
            key={l.step}
            id={`bp-g${i}`}
            width={l.step}
            height={l.step}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M${l.step} 0H0V${l.step}`}
              fill="none"
              stroke={RULE}
              strokeOpacity={l.alpha}
              strokeWidth={px * (l.step >= 1 ? 1.25 : 1)}
            />
          </pattern>
        ))}
        <WallHatches px={px} hatch={hatch} />
        <FloorPatterns px={px} />
      </defs>
      {levels.map((l, i) => (
        <rect
          key={l.step}
          x={vb.x}
          y={vb.y}
          width={vb.w}
          height={vb.h}
          fill={`url(#bp-g${i})`}
          pointerEvents="none"
        />
      ))}
    </>
  );
}
