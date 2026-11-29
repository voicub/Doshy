import type { ReactNode } from 'react';

/**
 * A tiny illustration of each card kind for the card gallery: what the card looks like, drawn from a handful of SVG shapes on theme tokens (nothing animated,
 * nothing live). `A` = the accent line, `F` = the accent wash, `M` = the muted ink. Unknown kinds fall back to a plain tile.
 */
const A = 'var(--accent)';
const F = 'rgb(var(--accent-rgb) / 0.22)';
const M = 'var(--muted)';
const L = 'rgb(var(--line-rgb) / 0.35)';

const bar = (x: number, y: number, w: number, fill = L) => (
  <rect x={x} y={y} width={w} height="4" rx="2" fill={fill} />
);
const dot = (cx: number, cy: number, r: number, fill = A) => (
  <circle cx={cx} cy={cy} r={r} fill={fill} />
);
const tile = (x: number, y: number, w = 26, h = 20, on = false) => (
  <rect
    x={x}
    y={y}
    width={w}
    height={h}
    rx="5"
    fill={on ? F : 'none'}
    stroke={on ? A : L}
    strokeWidth="1.2"
  />
);

const ART: Record<string, ReactNode> = {
  rooms: (
    <>
      {tile(8, 8, 36, 18, true)}
      {tile(52, 8, 36, 18)}
      {tile(8, 32, 36, 18)}
      {tile(52, 32, 36, 18, true)}
      {bar(13, 14, 14, A)}
      {bar(57, 14, 12)}
    </>
  ),
  lights: (
    <>
      {dot(24, 24, 11, F)}
      <circle cx="24" cy="24" r="11" fill="none" stroke={A} strokeWidth="1.4" />
      {dot(24, 24, 4)}
      {tile(46, 10, 42, 16, true)}
      {tile(46, 32, 42, 16)}
      <circle cx="80" cy="18" r="4" fill={A} />
    </>
  ),
  climate: (
    <>
      <path
        d="M16 42a24 24 0 0 1 64 0"
        fill="none"
        stroke={L}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M16 42a24 24 0 0 1 40-20"
        fill="none"
        stroke={A}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <text x="48" y="46" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">
        21°
      </text>
    </>
  ),
  covers: (
    <>
      {tile(10, 8, 30, 40)}
      <rect x="10" y="8" width="30" height="22" rx="5" fill={F} stroke={A} strokeWidth="1.2" />
      {tile(54, 8, 30, 40)}
      <rect x="54" y="8" width="30" height="10" rx="5" fill={F} stroke={A} strokeWidth="1.2" />
    </>
  ),
  scenes: (
    <>
      {tile(8, 10, 24, 36, true)}
      {tile(36, 10, 24, 36)}
      {tile(64, 10, 24, 36)}
      <path d="M20 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={A} />
    </>
  ),
  people: (
    <>
      {dot(24, 22, 9, F)}
      {dot(48, 22, 9, F)}
      {dot(72, 22, 9, 'none')}
      <circle cx="24" cy="22" r="9" fill="none" stroke={A} strokeWidth="1.4" />
      <circle cx="48" cy="22" r="9" fill="none" stroke={A} strokeWidth="1.4" />
      <circle cx="72" cy="22" r="9" fill="none" stroke={L} strokeWidth="1.4" />
      {bar(14, 40, 20)}
      {bar(38, 40, 20)}
      {bar(62, 40, 20)}
    </>
  ),
  cameras: (
    <>
      <rect x="8" y="8" width="80" height="40" rx="6" fill={F} stroke={A} strokeWidth="1.2" />
      <path d="M8 40l24-14 18 10 14-8 24 12v8H8z" fill="rgb(var(--accent-rgb) / 0.3)" />
      {dot(20, 17, 3)}
    </>
  ),
  media: (
    <>
      {tile(8, 10, 30, 36, true)}
      {dot(23, 28, 6, A)}
      {bar(44, 14, 40)}
      {bar(44, 24, 28)}
      <rect x="44" y="38" width="44" height="4" rx="2" fill={L} />
      <rect x="44" y="38" width="26" height="4" rx="2" fill={A} />
    </>
  ),
  sensors: (
    <>
      {tile(8, 8, 38, 40, true)}
      {tile(50, 8, 38, 40)}
      <text x="27" y="32" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text)">
        21.4
      </text>
      <path d="M12 42l8-4 6 2 8-6" fill="none" stroke={A} strokeWidth="1.4" />
      <path d="M54 40l8-6 6 4 8-8" fill="none" stroke={M} strokeWidth="1.4" />
    </>
  ),
  energy: (
    <>
      <path
        d="M52 6L34 32h12l-4 18 20-28H50z"
        fill={F}
        stroke={A}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {bar(10, 42, 14)}
      {bar(72, 12, 14)}
    </>
  ),
  weather: (
    <>
      {dot(36, 24, 12, F)}
      <circle cx="36" cy="24" r="12" fill="none" stroke={A} strokeWidth="1.4" />
      <path
        d="M44 40a10 10 0 1 1 6-18 8 8 0 0 1 10 8 6 6 0 0 1-2 10z"
        fill="var(--panel-solid)"
        stroke={M}
        strokeWidth="1.3"
      />
    </>
  ),
  entities: (
    <>
      {tile(8, 8, 24, 18, true)}
      {tile(36, 8, 24, 18)}
      {tile(64, 8, 24, 18)}
      {tile(8, 32, 24, 18)}
      {tile(36, 32, 24, 18, true)}
      {tile(64, 32, 24, 18)}
    </>
  ),
  table: (
    <>
      {bar(8, 8, 80, F)}
      {[16, 26, 36, 46].map((y) => (
        <g key={y}>
          {bar(8, y, 30)}
          {bar(48, y, 14)}
          {bar(72, y, 16)}
        </g>
      ))}
    </>
  ),
  shortcuts: (
    <>
      {tile(8, 14, 38, 26, true)}
      {tile(50, 14, 38, 26)}
      <path
        d="M20 28h14m-5-5l5 5-5 5"
        fill="none"
        stroke={A}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </>
  ),
  note: (
    <>
      <rect
        x="12"
        y="6"
        width="72"
        height="44"
        rx="6"
        fill="rgb(var(--accent-rgb) / 0.1)"
        stroke={A}
        strokeWidth="1.2"
      />
      {bar(20, 16, 50, A)}
      {bar(20, 26, 56)}
      {bar(20, 36, 34)}
    </>
  ),
  graph: (
    <>
      <path d="M8 44h80M8 28h80M8 12h80" stroke={L} strokeWidth="0.8" />
      <path d="M8 40l14-10 12 6 14-18 14 12 12-8 14 4v18H8z" fill={F} />
      <path
        d="M8 40l14-10 12 6 14-18 14 12 12-8 14 4"
        fill="none"
        stroke={A}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </>
  ),
  gauge: (
    <>
      <path
        d="M18 42a30 30 0 0 1 60 0"
        fill="none"
        stroke={L}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M18 42a30 30 0 0 1 44-26"
        fill="none"
        stroke={A}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <text x="48" y="46" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text)">
        68%
      </text>
    </>
  ),
  stat: (
    <>
      <text x="10" y="32" fontSize="22" fontWeight="700" fill="var(--text)">
        24.1
      </text>
      <text x="10" y="46" fontSize="8" fontWeight="600" fill={A}>
        ▲ 2.4 vs yesterday
      </text>
      <path d="M56 22l8-4 7 3 7-9 10 4" fill="none" stroke={A} strokeWidth="1.6" />
    </>
  ),
  energyflow: (
    <>
      <path
        d="M26 16C40 16 40 28 48 28M70 16C56 16 56 28 48 28M48 28V42"
        fill="none"
        stroke={A}
        strokeWidth="1.6"
        strokeDasharray="3 3"
      />
      {dot(26, 16, 8, F)}
      {dot(70, 16, 8, F)}
      {dot(48, 42, 8, F)}
      {dot(48, 28, 5)}
      <circle cx="26" cy="16" r="8" fill="none" stroke={A} />
      <circle cx="70" cy="16" r="8" fill="none" stroke={M} />
      <circle cx="48" cy="42" r="8" fill="none" stroke={A} />
    </>
  ),
  presence: (
    <>
      {dot(20, 16, 7, F)}
      {dot(20, 16, 7, 'none')}
      <circle cx="20" cy="16" r="7" fill="none" stroke={A} strokeWidth="1.4" />
      <circle cx="20" cy="38" r="7" fill="none" stroke={L} strokeWidth="1.4" />
      <rect x="34" y="13" width="54" height="6" rx="3" fill={L} />
      <rect x="34" y="13" width="30" height="6" rx="3" fill={A} />
      <rect x="34" y="35" width="54" height="6" rx="3" fill={L} />
      <rect x="50" y="35" width="22" height="6" rx="3" fill={A} />
    </>
  ),
  clock: (
    <>
      <text x="48" y="34" textAnchor="middle" fontSize="26" fontWeight="700" fill="var(--text)">
        9:41
      </text>
      {bar(26, 42, 44, A)}
    </>
  ),
  embed: (
    <>
      <rect x="6" y="6" width="84" height="44" rx="6" fill="none" stroke={L} strokeWidth="1.2" />
      {tile(12, 12, 34, 16, true)}
      {tile(50, 12, 34, 16)}
      {tile(12, 32, 72, 12)}
    </>
  ),
  quick: (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          {tile(8 + i * 30, 8, 26, 40, i === 1)}
          {dot(21 + i * 30, 24, 7, i === 1 ? A : L)}
          {bar(14 + i * 30, 38, 14)}
        </g>
      ))}
    </>
  ),
  floorplan: (
    <>
      <rect x="8" y="6" width="80" height="44" rx="4" fill="none" stroke={L} strokeWidth="1.6" />
      <rect x="10" y="8" width="40" height="26" rx="2" fill={F} />
      <path d="M50 8v26M10 34h78M62 34v14" fill="none" stroke={L} strokeWidth="1.2" />
      {dot(30, 21, 4)}
      {dot(74, 20, 3, M)}
      {dot(74, 42, 3, A)}
    </>
  ),
  ticker: (
    <>
      {tile(8, 8, 80, 12, true)}
      {dot(15, 14, 2.5)}
      {bar(22, 12, 40, A)}
      {tile(8, 24, 80, 12)}
      {dot(15, 30, 2.5, M)}
      {bar(22, 28, 52)}
      {tile(8, 40, 80, 10)}
      {dot(15, 45, 2.5, M)}
      {bar(22, 43, 32)}
    </>
  ),
};

/** The picture for `kind` in the card gallery (decorative: the name and hint next to it say everything). */
export default function MobileKindArt({ kind }: { kind: string }) {
  return (
    <svg className="mc-art" viewBox="0 0 96 56" aria-hidden focusable="false">
      {ART[kind] ?? tile(30, 8, 36, 40, true)}
    </svg>
  );
}
