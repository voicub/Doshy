'use client';
import { useState } from 'react';
import { dist, formatLength, keepNewest, spread } from '@/features/measure/domain/measure.utils';
import type { Snapped } from '@/features/measure/domain/measure-snap.utils';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { uid } from '@/core/utils/uid.utils';
import { useLayerPointer } from '@/features/plan-editor/application/use-layer-pointer';
import { Catcher, SnapMarker, Tag } from '@/features/plan-editor/presentation/plan-tool-marks';
import { useMeasureUi } from '@/features/measure/application/measure-ui.store';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';
import { useSnap } from '@/features/measure/application/use-measure-snap';

/** Two clicks make a distance: a live line with the length and its two legs while the second point is chosen. */
export default function MeasureDistance(p: LayerProps) {
  const { plan, activeLevel, vb, u, px, touch } = p;
  const first = useMeasureUi((s) => s.first);
  const [cur, setCur] = useState<Snapped | null>(null);
  const snap = useSnap(plan, px, touch);
  const handlers = useLayerPointer({
    defer: true,
    hover: (pt, e) => setCur(snap(pt, e)),
    press: (pt, e) => {
      const s = snap(pt, e);
      setCur(s);
      const ui = useMeasureUi.getState();
      if (!ui.first) return ui.set({ first: s.p });
      if (dist(ui.first, s.p) < 0.005) return; // the same point twice measures nothing
      ui.set({
        first: null,
        measures: keepNewest(ui.measures, { id: uid(), a: ui.first, b: s.p, level: activeLevel }),
      });
    },
    cancel: () => useMeasureUi.getState().set({ first: null }),
    leave: () => setCur(null),
  });
  const { dx, dy } = first && cur ? spread(first, cur.p) : { dx: 0, dy: 0 };
  return (
    <>
      {first && cur && (
        <g pointerEvents="none">
          <line
            x1={first.x}
            y1={first.y}
            x2={cur.p.x}
            y2={cur.p.y}
            stroke={ACCENT}
            strokeWidth={1.5 * px}
            strokeDasharray={`${6 * px} ${4 * px}`}
          />
          <circle cx={first.x} cy={first.y} r={4 * px} fill={ACCENT} />
          <Tag
            x={(first.x + cur.p.x) / 2}
            y={(first.y + cur.p.y) / 2 - 10 * px}
            text={formatLength(dist(first, cur.p))}
            u={u}
            fill="var(--text)"
            size={0.26}
          />
          <Tag
            x={(first.x + cur.p.x) / 2}
            y={(first.y + cur.p.y) / 2 + 10 * px + 0.16 * u}
            text={`dx ${dx.toFixed(2)}  dy ${dy.toFixed(2)}`}
            u={u}
            fill={ACCENT}
            size={0.18}
          />
        </g>
      )}
      <Catcher vb={vb} handlers={handlers} />
      {cur && <SnapMarker at={cur.p} kind={cur.kind} u={u} px={px} />}
    </>
  );
}
