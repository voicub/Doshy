import { LINE, PAPER } from '@/features/plan-editor/domain/blueprint-paper.utils';
import { RULE } from './blueprint-patterns';

type Scale = { px: number; hatch: number };

/** Section hatches of cut walls (one per material family) and the solid hatch of columns. */
export function WallHatches({ px, hatch }: Scale) {
  const mark = px;
  return (
    <>
      {/* cut partition: single 45 degree section hatch; exterior (brick): cross-hatch */}
      <pattern
        id="bp-wall"
        width={hatch}
        height={hatch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={hatch} height={hatch} fill={PAPER} />
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={hatch}
          stroke={LINE}
          strokeOpacity={0.75}
          strokeWidth={mark}
        />
      </pattern>
      <pattern
        id="bp-wall-brick"
        width={hatch}
        height={hatch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={hatch} height={hatch} fill={PAPER} />
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={hatch}
          stroke={LINE}
          strokeOpacity={0.85}
          strokeWidth={mark}
        />
        <line
          x1="0"
          y1="0"
          x2={hatch}
          y2="0"
          stroke={LINE}
          strokeOpacity={0.55}
          strokeWidth={mark}
        />
      </pattern>
      <pattern
        id="solid-hatch"
        width={hatch}
        height={hatch}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={hatch} height={hatch} fill={PAPER} />
        <line
          x1="0"
          y1="0"
          x2="0"
          y2={hatch}
          stroke={LINE}
          strokeOpacity={0.9}
          strokeWidth={mark * 1.6}
        />
      </pattern>
      {/* cut walls by material: stipple for concrete, grain for wood, blocks for stone, squares for tile, upright lines for wallpaper and battens */}
      <pattern
        id="bp-wall-concrete"
        width={hatch * 2}
        height={hatch * 2}
        patternUnits="userSpaceOnUse"
      >
        <rect width={hatch * 2} height={hatch * 2} fill={PAPER} />
        {[
          [0.25, 0.3],
          [0.7, 0.2],
          [0.5, 0.75],
          [0.15, 0.85],
          [0.85, 0.65],
        ].map(([x, y], i) => (
          <circle
            key={i}
            cx={x * hatch * 2}
            cy={y * hatch * 2}
            r={mark * 0.9}
            fill={LINE}
            fillOpacity={0.8}
          />
        ))}
      </pattern>
      <pattern id="bp-wall-wood" width={hatch} height={hatch} patternUnits="userSpaceOnUse">
        <rect width={hatch} height={hatch} fill={PAPER} />
        <path
          d={`M0 ${hatch * 0.25}H${hatch}M0 ${hatch * 0.75}H${hatch}`}
          stroke={LINE}
          strokeOpacity={0.75}
          strokeWidth={mark}
          fill="none"
        />
      </pattern>
      <pattern
        id="bp-wall-stone"
        width={hatch * 3}
        height={hatch * 2}
        patternUnits="userSpaceOnUse"
      >
        <rect width={hatch * 3} height={hatch * 2} fill={PAPER} />
        <path
          d={`M0 0H${hatch * 3}M0 ${hatch}H${hatch * 3}M${hatch} 0V${hatch}M${hatch * 2} ${hatch}V${hatch * 2}`}
          stroke={LINE}
          strokeOpacity={0.8}
          strokeWidth={mark}
          fill="none"
        />
      </pattern>
      <pattern id="bp-wall-tile" width={hatch} height={hatch} patternUnits="userSpaceOnUse">
        <rect width={hatch} height={hatch} fill={PAPER} />
        <path
          d={`M${hatch} 0H0V${hatch}`}
          stroke={LINE}
          strokeOpacity={0.8}
          strokeWidth={mark}
          fill="none"
        />
      </pattern>
      <pattern id="bp-wall-stripes" width={hatch} height={hatch} patternUnits="userSpaceOnUse">
        <rect width={hatch} height={hatch} fill={PAPER} />
        <path
          d={`M${hatch * 0.5} 0V${hatch}`}
          stroke={LINE}
          strokeOpacity={0.85}
          strokeWidth={mark}
          fill="none"
        />
      </pattern>
      <pattern id="bp-wall-glass" width={hatch} height={hatch} patternUnits="userSpaceOnUse">
        <rect width={hatch} height={hatch} fill={PAPER} />
        <path
          d={`M0 ${hatch / 2}H${hatch}`}
          stroke={RULE}
          strokeOpacity={0.35}
          strokeWidth={mark}
          fill="none"
        />
      </pattern>
    </>
  );
}
