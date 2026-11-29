import { clamp } from '@/core/utils/math-util.utils';
import type { Kit } from './opening-kit';
import type { Draw } from './opening-door-symbols';

export const plainWindow = (k: Kit, high: boolean) => (
  <>
    {k.hairlines(0.035, k.hair, high)}
    {k.centre(high)}
  </>
);

export const sliding: Draw = (k) => (
  <>
    {k.line([-k.h, -0.035], [k.h * 0.1, -0.035])}
    {k.line([-k.h * 0.1, 0.035], [k.h, 0.035])}
    {k.arrow(-0.18 * k.w, 0.18 * k.w, k.inward * 0.13)}
  </>
);

export const tiltTurn: Draw = (k) => {
  const apex = k.hs - k.hd * 0.05;
  return (
    <>
      {k.hairlines()}
      {k.centre()}
      {k.hinged && k.hingeTick(k.hs)}
      {k.line([apex, 0], [k.hs - k.hd * k.w * 0.45, -0.07], { opacity: 0.7 })}
      {k.line([apex, 0], [k.hs - k.hd * k.w * 0.45, 0.07], { opacity: 0.7 })}
    </>
  );
};

export const bay: Draw = (k) => {
  const d = Math.min(0.5, k.w * 0.22);
  const fw = k.w - 2 * d;
  const n = -k.inward * d; // sticks out away from the room
  return (
    <>
      {k.poly(
        [
          [-k.h, 0],
          [-fw / 2, n],
          [fw / 2, n],
          [k.h, 0],
        ],
        false,
        { width: k.hair * 1.2 },
      )}
      {k.line([-k.h, 0], [k.h, 0], { opacity: 0.7 })}
    </>
  );
};

export const arched: Draw = (k) => {
  const r = Math.min(0.12, k.w / 4);
  return (
    <>
      {k.hairlines()}
      {k.centre()}
      {k.archGlyph(-k.h + r + 0.04, r, k.inward)}
      {k.archGlyph(k.h - r - 0.04, r, k.inward)}
    </>
  );
};

export const round: Draw = (k) => {
  const C = k.P(0, 0);
  return (
    <>
      {k.hairlines()}
      <circle
        cx={C.x}
        cy={C.y}
        r={Math.min(k.h, 0.18)}
        fill="none"
        stroke={k.edge}
        strokeWidth={k.hair}
      />
    </>
  );
};

export const glassBlock: Draw = (k) => {
  const cells = clamp(Math.round(k.w / 0.19), 1, 25);
  const pitch = k.w / cells;
  const h = Math.min(0.05, pitch * 0.5);
  return (
    <>
      {k.hairlines()}
      {Array.from({ length: cells }, (_, i) => {
        const s = -k.h + pitch * (i + 0.5);
        return (
          <g key={i}>
            {k.poly(
              [
                [s - h / 2, -h / 2],
                [s + h / 2, -h / 2],
                [s + h / 2, h / 2],
                [s - h / 2, h / 2],
              ],
              true,
              { width: k.hair * 0.6 },
            )}
          </g>
        );
      })}
    </>
  );
};

export const shopfront: Draw = (k) => {
  const panes = Math.max(1, Math.ceil(k.w / 1.2));
  return (
    <>
      {k.hairlines(0.05, k.hair * 1.6)}
      {Array.from({ length: panes - 1 }, (_, i) => {
        const s = -k.h + (k.w * (i + 1)) / panes;
        return <g key={i}>{k.line([s, -0.06], [s, 0.06], { width: k.hair * 1.2 })}</g>;
      })}
    </>
  );
};

export const casement: Draw = (k) => (
  <>
    {k.hairlines()}
    {k.centre()}
    {k.hinged && k.hingeTick(k.hs)}
  </>
);
