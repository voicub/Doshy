'use client';
import { CompassIcon } from '@phosphor-icons/react';
import { useRef, useState, type PointerEvent as RPE } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import { Block } from '@/features/site/presentation/site-bits';
import { useStore } from '@/features/plans/application/plans.store';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import {
  HEADINGS,
  bearingFromDial,
  bearingFromLine,
  wrapBearing,
} from '@/features/floor-import/domain/north.utils';

const SIZE = 120;
const C = SIZE / 2;

/** A compass: "up" on the plan is fixed at the top and the needle points where north is; drag it. A drag is one undo step. */
function Dial({ bearing }: { bearing: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const open = useRef(false);
  const aim = (e: RPE<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const b = bearingFromDial(
      { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      { x: e.clientX, y: e.clientY },
    );
    if (b !== null) useStore.getState().setBearing(b);
  };
  const end = () => {
    if (!open.current) return;
    open.current = false;
    useStore.getState().endEdit();
  };
  return (
    <svg
      ref={ref}
      className="fi-dial"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={`Compass: the top of the plan faces ${bearing} degrees`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        open.current = true;
        useStore.getState().beginEdit();
        e.currentTarget.setPointerCapture(e.pointerId);
        aim(e);
      }}
      onPointerMove={(e) => open.current && aim(e)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <circle cx={C} cy={C} r={C - 4} fill="none" stroke="var(--accent-line)" />
      <path d={`M${C} 6 l-5 9 h10 z`} fill="var(--muted)" />
      <text x={C} y={26} textAnchor="middle" fontSize="9" fill="var(--muted)">
        plan up
      </text>
      <g transform={`rotate(${-bearing} ${C} ${C})`}>
        <path d={`M${C} ${C - 38} L${C + 9} ${C} L${C - 9} ${C} Z`} fill="var(--accent)" />
        <path
          d={`M${C} ${C + 38} L${C + 9} ${C} L${C - 9} ${C} Z`}
          fill="var(--muted)"
          fillOpacity={0.5}
        />
        <text
          x={C}
          y={C - 42}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="var(--accent)"
        >
          N
        </text>
      </g>
    </svg>
  );
}

/** The line is clicked on the plan (see the layer); here the person says which way it points. */
function FromLine({ pts }: { pts: { x: number; y: number }[] }) {
  const [heading, setHeading] = useState(0);
  const b = pts.length === 2 ? bearingFromLine(pts[0], pts[1], heading) : null;
  return (
    <>
      <p className="hint" role="status">
        {pts.length < 2
          ? pts.length === 0
            ? 'Click the start of a line whose direction you know (a street, a north arrow).'
            : 'Now click the other end of it.'
          : 'Which way does that line point, from the first click to the second?'}
      </p>
      {pts.length === 2 && (
        <>
          <div className="fi-headings" role="radiogroup" aria-label="Compass direction of the line">
            {HEADINGS.map((h) => (
              <button
                key={h.deg}
                type="button"
                role="radio"
                aria-checked={heading === h.deg}
                className="btn"
                onClick={() => setHeading(h.deg)}
              >
                {h.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn sp-wide primary"
            disabled={b === null}
            onClick={() => {
              if (b === null) return;
              useStore.getState().setBearing(b);
              useFloorImport.getState().northStop();
            }}
          >
            Set north ({b ?? 0} degrees)
          </button>
        </>
      )}
      <button
        type="button"
        className="btn sp-wide"
        onClick={() => useFloorImport.getState().northStop()}
      >
        Cancel (Esc)
      </button>
    </>
  );
}

/** North: drag the compass, type the bearing, or click along a line whose compass direction you know. The sun in the 3D view and the compass in the corner follow it. */
export default function NorthBlock() {
  const bearing = useStore((s) => s.plan.bearing ?? 0);
  const pts = useFloorImport((s) => s.northPts);
  const setBearing = useStore((s) => s.setBearing);
  return (
    <Block title="North" name="north">
      <Dial bearing={bearing} />
      <label className="field">
        <MonoLabel>The top of the plan faces (degrees, 0 = north)</MonoLabel>
        <input
          key={bearing}
          type="number"
          inputMode="numeric"
          min={0}
          max={359}
          defaultValue={bearing}
          onBlur={(e) => e.target.value !== '' && setBearing(wrapBearing(Number(e.target.value)))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {pts ? (
        <FromLine pts={pts} />
      ) : (
        <button
          type="button"
          className="btn sp-wide"
          onClick={() => useFloorImport.getState().northStart()}
        >
          <CompassIcon size={16} aria-hidden /> Set north from a line
        </button>
      )}
      <p className="field-note">
        North decides where the real sun shines. A picture of a plan often has a north arrow: click
        along it, then pick the direction it points.
      </p>
    </Block>
  );
}
