import type { FloorKind } from '@/features/plans/domain/plan.model';

export const RULE = 'var(--plan-rule)'; // millimetre-paper rulings

type FloorPattern = {
  kind: FloorKind;
  w: number;
  h: number;
  d: string;
  dots?: [number, number][];
  strong?: boolean;
};
/** Plan symbols of the floors added after the original five. Tile sizes are metres. */
const FLOOR_PATTERNS: FloorPattern[] = [
  { kind: 'oak', w: 1, h: 0.2, d: 'M0 0H1M0.3 0V0.2' },
  { kind: 'darkwood', w: 1, h: 0.12, d: 'M0 0H1M0.6 0V0.12', strong: true },
  {
    kind: 'herringbone',
    w: 0.4,
    h: 0.2,
    d: 'M0 0.2L0.1 0.1L0.2 0.2L0.3 0.1L0.4 0.2M0.1 0.1V0M0.3 0.1V0',
  },
  { kind: 'laminate', w: 0.8, h: 0.2, d: 'M0 0H0.8M0.2 0V0.2M0.6 0V0.2' },
  { kind: 'tilelarge', w: 0.9, h: 0.9, d: 'M0.9 0H0V0.9M0.12 0.78L0.78 0.12', strong: true },
  { kind: 'mosaic', w: 0.1, h: 0.1, d: 'M0.1 0H0V0.1' },
  {
    kind: 'marble',
    w: 1,
    h: 1,
    d: 'M0.05 0.95C0.3 0.6 0.4 0.75 0.6 0.45S0.85 0.3 0.97 0.05M0.4 1C0.5 0.8 0.7 0.9 0.8 0.7S0.95 0.6 1 0.55',
    strong: true,
  },
  {
    kind: 'terrazzo',
    w: 0.5,
    h: 0.5,
    d: 'M0.1 0.1l0.04 0.02l-0.01 0.04zM0.32 0.28l0.05 -0.02l0.01 0.05zM0.12 0.4l0.03 0.03',
    dots: [
      [0.4, 0.08],
      [0.22, 0.22],
      [0.45, 0.42],
    ],
  },
  {
    kind: 'concrete',
    w: 0.3,
    h: 0.3,
    d: 'M0.06 0.2l0.03 0.02l-0.03 0.02z',
    dots: [
      [0.1, 0.06],
      [0.22, 0.12],
      [0.18, 0.26],
      [0.04, 0.14],
    ],
  },
  {
    kind: 'polished',
    w: 0.4,
    h: 0.4,
    d: 'M0 0.4L0.4 0M0.2 0.4L0.4 0.2',
    dots: [
      [0.08, 0.08],
      [0.3, 0.34],
    ],
  },
  {
    kind: 'slabs',
    w: 1.2,
    h: 0.8,
    d: 'M0 0H1.2M0 0.4H1.2M0.5 0V0.4M0.9 0.4V0.8M0 0.8H1.2M0.2 0.4V0.8',
    strong: true,
  },
  {
    kind: 'slate',
    w: 0.8,
    h: 0.4,
    d: 'M0 0H0.8M0.3 0V0.4M0.6 0V0.4M0.1 0.15L0.2 0.1M0.4 0.25L0.5 0.2',
    strong: true,
  },
  { kind: 'vinyl', w: 1, h: 0.2, d: 'M0 0H1', strong: true },
  { kind: 'paving', w: 0.2, h: 0.1, d: 'M0 0.1L0.05 0.05L0.1 0.1L0.15 0.05L0.2 0.1' },
  {
    kind: 'gravel',
    w: 0.5,
    h: 0.5,
    d: '',
    dots: [
      [0.06, 0.1],
      [0.2, 0.34],
      [0.36, 0.14],
      [0.44, 0.44],
      [0.1, 0.46],
      [0.3, 0.3],
    ],
  },
  { kind: 'sand', w: 0.3, h: 0.2, d: 'M0.03 0.05H0.08M0.17 0.14H0.23M0.24 0.03H0.27' },
  { kind: 'deck', w: 1, h: 0.14, d: 'M0 0H1M0.5 0V0.14', strong: true },
  {
    kind: 'asphalt',
    w: 0.25,
    h: 0.25,
    d: 'M0.05 0.05H0.09M0.14 0.17H0.18',
    dots: [
      [0.2, 0.06],
      [0.08, 0.2],
      [0.17, 0.12],
    ],
  },
  {
    kind: 'water',
    w: 0.6,
    h: 0.3,
    d: 'M0 0.15Q0.075 0.05 0.15 0.15T0.3 0.15T0.45 0.15T0.6 0.15',
    strong: true,
  },
  {
    kind: 'cobble',
    w: 0.6,
    h: 0.4,
    d: 'M0 0.2H0.6M0.15 0V0.2M0.45 0.2V0.4M0.4 0V0.2M0.1 0.2V0.4',
    dots: [
      [0.28, 0.1],
      [0.25, 0.3],
    ],
    strong: true,
  },
  {
    kind: 'flagstone',
    w: 1.2,
    h: 0.8,
    d: 'M0 0.3L0.55 0.36L1.2 0.28M0.55 0.36L0.5 0.8M0.9 0.3L0.95 0M0.2 0.8L0.25 0.58',
    strong: true,
  },
  { kind: 'pavers_grey', w: 0.4, h: 0.2, d: 'M0 0H0.4M0 0.1H0.4M0.1 0V0.1M0.3 0.1V0.2' },
  {
    kind: 'pavers_sand',
    w: 0.3,
    h: 0.3,
    d: 'M0 0H0.3M0 0.15H0.3M0.15 0V0.15M0 0.15V0.3M0.3 0.15V0.3',
  },
  { kind: 'pavers_red', w: 0.4, h: 0.2, d: 'M0 0.2L0.1 0.1L0.2 0.2L0.3 0.1L0.4 0.2M0 0H0.4' },
  {
    kind: 'mulch',
    w: 0.4,
    h: 0.4,
    d: 'M0.05 0.1l0.06 0.02M0.24 0.06l0.05 -0.02M0.12 0.28l0.07 0.03M0.3 0.34l0.05 -0.03',
    dots: [
      [0.3, 0.2],
      [0.06, 0.36],
    ],
  },
  {
    kind: 'soil',
    w: 0.5,
    h: 0.5,
    d: 'M0.1 0.1l0.04 0.02M0.34 0.28l0.04 -0.02',
    dots: [
      [0.4, 0.1],
      [0.2, 0.3],
      [0.08, 0.44],
      [0.44, 0.46],
    ],
  },
  { kind: 'turf', w: 0.3, h: 0.12, d: 'M0.02 0.06H0.12M0.17 0.06H0.28', strong: true },
  { kind: 'rubber', w: 0.25, h: 0.25, d: 'M0 0.125H0.25M0.125 0V0.25', dots: [[0.125, 0.125]] },
];

/** The floors' drafting symbols. */
export function FloorPatterns({ px }: { px: number }) {
  const floorAlpha = 0.16;
  return (
    <>
      <pattern id="bp-floor-wood" width="1" height="0.16" patternUnits="userSpaceOnUse">
        <path d="M0 0H1" stroke={RULE} strokeOpacity={floorAlpha} strokeWidth={px} fill="none" />
      </pattern>
      <pattern id="bp-floor-tile" width="0.4" height="0.4" patternUnits="userSpaceOnUse">
        <path
          d="M0.4 0H0V0.4"
          stroke={RULE}
          strokeOpacity={floorAlpha + 0.04}
          strokeWidth={px}
          fill="none"
        />
      </pattern>
      <pattern id="bp-floor-brick" width="0.25" height="0.125" patternUnits="userSpaceOnUse">
        <path
          d="M0 0H0.25M0 0V0.0625M0.125 0.0625V0.125"
          stroke={RULE}
          strokeOpacity={floorAlpha}
          strokeWidth={px}
          fill="none"
        />
      </pattern>
      <pattern id="bp-floor-grass" width="0.6" height="0.6" patternUnits="userSpaceOnUse">
        <path
          d="M0.1 0.2L0.15 0.1L0.2 0.2M0.4 0.5L0.45 0.4L0.5 0.5"
          stroke={RULE}
          strokeOpacity={floorAlpha + 0.06}
          strokeWidth={px}
          fill="none"
        />
      </pattern>
      {/* floors, newer kinds: each one a drafting symbol of its own (see FLOOR_PATTERNS) */}
      {FLOOR_PATTERNS.map(({ kind, w, h, d, dots, strong }) => (
        <pattern
          key={kind}
          id={`bp-floor-${kind}`}
          width={w}
          height={h}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={d}
            stroke={RULE}
            strokeOpacity={floorAlpha + (strong ? 0.06 : 0)}
            strokeWidth={px}
            fill="none"
          />
          {dots?.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={Math.max(px * 0.9, 0.008)}
              fill={RULE}
              fillOpacity={floorAlpha + 0.1}
            />
          ))}
        </pattern>
      ))}
    </>
  );
}
