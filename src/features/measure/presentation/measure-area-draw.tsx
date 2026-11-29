'use client';
import { useState } from 'react';
import { dist, areaText, polygonCentroid } from '@/features/measure/domain/measure.utils';
import type { Snapped } from '@/features/measure/domain/measure-snap.utils';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { useLayerPointer } from '@/features/plan-editor/application/use-layer-pointer';
import {
  Catcher,
  SnapMarker,
  Tag,
  pointsOf,
} from '@/features/plan-editor/presentation/plan-tool-marks';
import { closeArea, useMeasureUi } from '@/features/measure/application/measure-ui.store';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';
import { useSnap } from '@/features/measure/application/use-measure-snap';

const CLOSE_PX = 14; // the first point of a polygon closes it this close

/** Click the corners of any shape; click the first corner, double-click, Enter or Done closes it. Area and the way round show live. */
export default function MeasureAreaDraw(p: LayerProps) {
  const { plan, activeLevel, vb, u, px, touch } = p;
  const draft = useMeasureUi((s) => s.draft);
  const [cur, setCur] = useState<Snapped | null>(null);
  const snap = useSnap(plan, px, touch);
  const handlers = useLayerPointer({
    defer: true,
    hover: (pt, e) => setCur(snap(pt, e)),
    press: (pt, e) => {
      const s = snap(pt, e);
      const ui = useMeasureUi.getState();
      const last = ui.draft[ui.draft.length - 1];
      if (ui.draft.length >= 3 && dist(s.p, ui.draft[0]) <= CLOSE_PX * px)
        return closeArea(activeLevel);
      if (last && dist(last, s.p) < 0.01) return; // the second click of a double click
      ui.set({ draft: [...ui.draft, s.p] });
    },
    cancel: () => useMeasureUi.getState().set({ draft: [] }),
    leave: () => setCur(null),
  });
  const shape = cur ? [...draft, cur.p] : draft;
  return (
    <>
      {draft.length > 0 && (
        <g pointerEvents="none">
          <polygon
            points={pointsOf(shape)}
            fill={ACCENT}
            fillOpacity={0.1}
            stroke={ACCENT}
            strokeWidth={1.5 * px}
            strokeDasharray={`${6 * px} ${4 * px}`}
            strokeLinejoin="round"
          />
          {draft.map((d, i) => (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={(i === 0 && draft.length >= 3 ? 6 : 3.5) * px}
              fill={ACCENT}
            />
          ))}
          {shape.length >= 3 && (
            <Tag
              x={polygonCentroid(shape).x}
              y={polygonCentroid(shape).y}
              text={areaText(shape)}
              u={u}
              size={0.24}
            />
          )}
        </g>
      )}
      <Catcher vb={vb} handlers={handlers} onDoubleClick={() => closeArea(activeLevel)} />
      {cur && <SnapMarker at={cur.p} kind={cur.kind} u={u} px={px} />}
    </>
  );
}
