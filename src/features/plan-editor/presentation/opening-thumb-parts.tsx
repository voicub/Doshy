// Front-elevation blueprint icons, 48x48. Hairline strokes in currentColor;
// the accent colour marks only the one detail that identifies each style.
export const A = 'var(--accent)';
export const FILL = 0.14;

export const Wall = () => (
  <g opacity={0.45}>
    <path d="M3 4v40M6 4v40M42 4v40M45 4v40" />
  </g>
);
export const Floor = () => <path d="M2 44h44" opacity={0.6} />;
export const Glass = (p: { x: number; y: number; w: number; h: number }) => (
  <rect {...p} fill="currentColor" fillOpacity={FILL} />
);
export const Knob = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r={1.2} />;
export const Arrow = ({ d }: { d: string }) => <path d={d} stroke={A} />;
// Swing "V": apex on the hinge side, opens toward the handle side.
export const V = ({ x1, x2, y1, y2 }: { x1: number; x2: number; y1: number; y2: number }) => (
  <path d={`M${x2} ${y1}L${x1} ${(y1 + y2) / 2}L${x2} ${y2}`} stroke={A} strokeDasharray="2 1.5" />
);

// Standard door: 22 x 38 at x 13..35.
export const DR = { x: 13, y: 6, w: 22, h: 38 };
