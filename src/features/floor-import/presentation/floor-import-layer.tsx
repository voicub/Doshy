'use client';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { Frame } from '@/features/plans/domain/plan-view.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { useStore } from '@/features/plans/application/plans.store';
import { activeLevelId, onLevel } from '@/features/plans/domain/levels.utils';
import { svgPoint } from '@/features/trace/domain/trace-svg.utils';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import { useImportPreview } from '@/features/floor-import/application/import-preview.selectors';
import type { Seg } from '@/features/floor-import/domain/measured-rooms.utils';

type Props = { vb: Frame; px: number; touch: number };

const BAD = 'var(--bad)';
const WARN = 'var(--warn)';
const SNAP_PX = 14;

const dPath = (segs: readonly Seg[]) =>
  segs.map((s) => `M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}`).join('');

function nearest(p: Pt, pts: readonly Pt[], reach: number): Pt {
  let [best, bd] = [p, reach];
  for (const q of pts) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) [best, bd] = [q, d];
  }
  return best;
}

/** Catches the clicks of "line it up" and "set north", and snaps them: drawing corners on odd and plan wall ends on even clicks of the match, free points for north. */
function Capture({
  vb,
  px,
  ends,
  planEnds,
}: {
  vb: Frame;
  px: number;
  ends: Pt[];
  planEnds: Pt[];
}) {
  const matchN = useFloorImport((s) => s.matchPts?.length ?? -1);
  const northN = useFloorImport((s) => s.northPts?.length ?? -1);
  const finger = useRef<number | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const live = matchN >= 0 || (northN >= 0 && northN < 2);
  useEffect(() => {
    if (!live) return;
    // Esc leaves the tool and nothing else: this runs before the plan's own keys
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      const s = useFloorImport.getState();
      s.matchStop();
      s.northStop();
    };
    window.addEventListener('keydown', on, true);
    return () => window.removeEventListener('keydown', on, true);
  }, [live]);
  if (!live) return null;
  const snapped = (e: RPE<SVGRectElement>): Pt | null => {
    const p = svgPoint(e);
    if (!p) return null;
    if (matchN >= 0) return nearest(p, matchN % 2 === 0 ? ends : planEnds, SNAP_PX * px);
    return p;
  };
  const place = (e: RPE<SVGRectElement>) => {
    const p = snapped(e);
    if (!p) return;
    const s = useFloorImport.getState();
    if (matchN >= 0) s.matchPoint(p);
    else s.northPoint(p);
  };
  const down = (e: RPE<SVGRectElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (e.pointerType !== 'touch') return place(e);
    if (finger.current !== null) {
      finger.current = null; // a second finger is a pinch, not a point
      return setHover(null);
    }
    finger.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setHover(snapped(e));
  };
  const up = (e: RPE<SVGRectElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    place(e);
    setHover(null);
  };
  return (
    <g>
      <rect
        x={vb.x}
        y={vb.y}
        width={vb.w}
        height={vb.h}
        fill="transparent"
        style={{ cursor: 'crosshair' }}
        onPointerDown={down}
        onPointerMove={(e) =>
          (e.pointerType !== 'touch' || finger.current === e.pointerId) && setHover(snapped(e))
        }
        onPointerUp={up}
        onPointerCancel={() => ((finger.current = null), setHover(null))}
        onPointerLeave={() => finger.current === null && setHover(null)}
      />
      {hover && (
        <circle
          cx={hover.x}
          cy={hover.y}
          r={6 * px}
          fill="none"
          stroke={ACCENT}
          strokeWidth={1.5 * px}
          pointerEvents="none"
        />
      )}
    </g>
  );
}

function Dots({ pts, px, line }: { pts: readonly Pt[]; px: number; line?: boolean }) {
  return (
    <g pointerEvents="none">
      {line && pts.length === 2 && (
        <line
          x1={pts[0].x}
          y1={pts[0].y}
          x2={pts[1].x}
          y2={pts[1].y}
          stroke={ACCENT}
          strokeWidth={1.5 * px}
          strokeDasharray={`${6 * px} ${4 * px}`}
        />
      )}
      {pts.map((p, i) => (
        <g key={i}>
          <circle
            cx={p.x}
            cy={p.y}
            r={6 * px}
            fill="var(--plan-paper)"
            fillOpacity={0.7}
            stroke={ACCENT}
            strokeWidth={1.5 * px}
          />
          <text x={p.x} y={p.y - 9 * px} fontSize={11 * px} textAnchor="middle" fill="var(--text)">
            {i + 1}
          </text>
        </g>
      ))}
    </g>
  );
}

/** The picture of what the import would do, one path per kind so a drawing of thousands of lines stays cheap. */
function Active({ vb, px }: Props) {
  const preview = useImportPreview();
  const matchPts = useFloorImport((s) => s.matchPts);
  const northPts = useFloorImport((s) => s.northPts);
  const hover = useFloorImport((s) => s.hoverMove);
  const level = useStore((s) => activeLevelId(s));
  const plan = useStore((s) => s.plan);
  const planWalls = useMemo(() => onLevel(plan, level).walls, [plan, level]);
  const ends = preview ? preview.placed.walls.flatMap((w) => [w.a, w.b]) : [];
  const planEnds = planWalls.flatMap((w) => [w.a, w.b]);
  const d = preview?.result.diff;
  const picked = d?.moves.find((m) => m.id === hover);
  return (
    <g aria-hidden>
      {d && (
        <g pointerEvents="none" fill="none" strokeLinecap="round">
          {d.roomRects.map((r, i) => (
            <rect
              key={i}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              fill={ACCENT}
              fillOpacity={0.08}
              stroke={ACCENT}
              strokeOpacity={0.35}
              strokeWidth={px}
            />
          ))}
          <path
            d={dPath(d.removeWalls)}
            stroke={BAD}
            strokeOpacity={0.8}
            strokeWidth={2 * px}
            strokeDasharray={`${6 * px} ${4 * px}`}
          />
          <path
            d={dPath(d.moves.map((m) => m.from))}
            stroke={WARN}
            strokeOpacity={0.7}
            strokeWidth={1.5 * px}
            strokeDasharray={`${4 * px} ${4 * px}`}
          />
          <path d={dPath(d.moves.map((m) => m.to))} stroke={WARN} strokeWidth={3 * px} />
          <path d={dPath(d.addWalls)} stroke={ACCENT} strokeWidth={3 * px} />
          {picked && (
            <path
              d={dPath([picked.to])}
              stroke="var(--text)"
              strokeWidth={6 * px}
              strokeOpacity={0.55}
            />
          )}
          {preview?.placed.openings.map((o, i) => (
            <circle
              key={i}
              cx={o.at.x}
              cy={o.at.y}
              r={4 * px}
              stroke={o.type === 'door' ? ACCENT : WARN}
              strokeWidth={1.5 * px}
            />
          ))}
        </g>
      )}
      {matchPts && <Dots pts={matchPts} px={px} />}
      {northPts && <Dots pts={northPts} px={px} line />}
      <Capture vb={vb} px={px} ends={ends} planEnds={planEnds} />
    </g>
  );
}

/** Mounted once in the plan's overlay layers: nothing renders until a file is being previewed or a north line is being clicked. */
export default function FloorImportLayer(props: Props) {
  const on = useFloorImport((s) => !!s.parsed || s.northPts !== null);
  return on ? <Active {...props} /> : null;
}
