import type { ReactNode } from 'react';
import type { Kit, Q } from './opening-kit';

export type Draw = (k: Kit) => ReactNode;

const FAINT = { dashed: true, opacity: 0.7 } as const; // an opening with no leaf: a dashed line across it

export const doubleLeaves = (k: Kit, french: boolean) => (
  <>
    {k.leaf(-k.h, k.h, french)}
    {k.leaf(k.h, k.h, french)}
  </>
);

export const sidelight: Draw = (k) => {
  const lw = Math.min(0.9, k.w - 0.35);
  const end = k.hs - k.hd * lw; // the leaf's closed tip; the glass panel fills the rest of the span
  return (
    <>
      {k.leaf(k.hs, lw)}
      {k.line([end, -0.03], [-k.hs, -0.03])}
      {k.line([end, 0.03], [-k.hs, 0.03])}
    </>
  );
};

export const slidingGlass: Draw = (k) => {
  const pw = k.w * 0.58;
  return (
    <>
      {k.rect(-k.h, -k.h + pw, 0.04, 0.03)}
      {k.rect(k.h - pw, k.h, -0.04, 0.03)}
      {k.arrow(-0.2 * k.w, 0.2 * k.w, k.side * 0.2)}
    </>
  );
};

export const pocket: Draw = (k) => {
  const ll = k.w + 0.1;
  const n = k.inward * (k.wallW / 2 + 0.04);
  const out = k.hs + k.hd * ll; // the open leaf lies beyond the jamb on the hinge side
  return (
    <>
      {k.rect(-ll / 2, ll / 2, n, 0.05)}
      {k.poly(
        [
          [k.hs, n - 0.025],
          [out, n - 0.025],
          [out, n + 0.025],
          [k.hs, n + 0.025],
        ],
        true,
        { dashed: true },
      )}
      {k.line([-k.hd * k.h, n + k.inward * 0.05], [out, n + k.inward * 0.05], { opacity: 0.7 })}
    </>
  );
};

export const folding: Draw = (k) => {
  const amp = 0.12;
  return k.poly(
    [0, 1, 2, 3, 4].map((i): Q => [-k.h + (k.w * i) / 4, i % 2 ? k.side * amp : 0]),
    false,
    { width: k.hair * 1.2 },
  );
};

export const arch: Draw = (k) => (
  <>
    {k.line([-k.h, 0], [k.h, 0], FAINT)}
    {k.archGlyph(0, Math.min(k.h, 0.2), k.side)}
  </>
);

export const passage: Draw = (k) => k.line([-k.h, 0], [k.h, 0], FAINT);

export const garageSectional: Draw = (k) => (
  <>
    {k.line([-k.h, 0], [k.h, 0], FAINT)}
    {k.rails(true)}
  </>
);

export const garageRoller: Draw = (k) => (
  <>
    {k.line([-k.h, 0], [k.h, 0], FAINT)}
    {k.rect(-k.h, k.h, k.inward * 0.09, 0.18, k.edge)}
    {k.rails(false)}
  </>
);

export const twin: Draw = (k) => (
  <>
    {k.hairlines()}
    {k.centre()}
    {k.line([0, -0.05], [0, 0.05])}
    {k.hinged && (
      <>
        {k.hingeTick(-k.h)}
        {k.hingeTick(k.h)}
      </>
    )}
  </>
);

/** A single door: the original look, drawn straight from the DoorSwing. */
export const singleDoor: Draw = ({ sw, w, blocked, warn, edge, hair, dash }) => {
  const turn =
    (sw.arcStart.x - sw.hinge.x) * (sw.arcEnd.y - sw.hinge.y) -
      (sw.arcStart.y - sw.hinge.y) * (sw.arcEnd.x - sw.hinge.x) >
    0
      ? 1
      : 0;
  const sector = `M${sw.hinge.x} ${sw.hinge.y}L${sw.arcStart.x} ${sw.arcStart.y}A${w} ${w} 0 0 ${turn} ${sw.arcEnd.x} ${sw.arcEnd.y}Z`;
  return (
    <>
      {blocked && (
        <path
          d={sector}
          fill={warn}
          fillOpacity={0.12}
          stroke={warn}
          strokeWidth={hair}
          pointerEvents="none"
        />
      )}
      <line
        x1={sw.hinge.x}
        y1={sw.hinge.y}
        x2={sw.leafEnd.x}
        y2={sw.leafEnd.y}
        stroke={blocked ? warn : edge}
        strokeWidth={hair * 1.4}
      />
      <path
        d={`M${sw.arcStart.x} ${sw.arcStart.y}A${w} ${w} 0 0 ${turn} ${sw.arcEnd.x} ${sw.arcEnd.y}`}
        fill="none"
        stroke={blocked ? warn : edge}
        strokeOpacity={blocked ? 0.9 : 0.55}
        strokeWidth={hair}
        strokeDasharray={dash}
      />
    </>
  );
};
