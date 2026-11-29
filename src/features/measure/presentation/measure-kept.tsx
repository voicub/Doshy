'use client';
import { addAnnotation } from '@/features/plan-editor/domain/annotations.utils';
import { dimensionOf } from '@/features/plan-editor/domain/annotation-tools.utils';
import {
  dist,
  formatLength,
  spread,
  areaText,
  polygonCentroid,
} from '@/features/measure/domain/measure.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { uid } from '@/core/utils/uid.utils';
import { DimLine } from '@/features/plan-editor/presentation/dimensions';
import { ChipButton, Tag, pointsOf } from '@/features/plan-editor/presentation/plan-tool-marks';
import { useMeasureUi } from '@/features/measure/application/measure-ui.store';
import type { Area } from '@/features/measure/domain/measure.model';
import { ACCENT } from '@/features/plan-editor/domain/plan-style.utils';

/** The distances and areas kept this session, on this level: removable, and a distance can be kept in the plan. */
export default function MeasureKept({ activeLevel, u, px, dpx, touch }: LayerProps) {
  const measures = useMeasureUi((s) => s.measures);
  const areas = useMeasureUi((s) => s.areas);
  const set = useMeasureUi((s) => s.set);
  const keep = (id: string) => {
    const m = measures.find((x) => x.id === id);
    if (!m) return;
    const dim = dimensionOf(m.a, m.b, uid(), m.level);
    if (dim) useStore.getState().editPlan((plan) => addAnnotation(plan, dim));
    set({ measures: measures.filter((x) => x.id !== id) });
  };
  return (
    <>
      {measures
        .filter((m) => m.level === activeLevel)
        .map((m) => {
          const mid = { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
          const { dx, dy } = spread(m.a, m.b);
          const len = dist(m.a, m.b);
          const n = { x: -(m.b.y - m.a.y) / len, y: (m.b.x - m.a.x) / len };
          const side = n.y > 0 || (n.y === 0 && n.x > 0) ? 1 : -1; // the controls sit on the side the label is not
          const at = { x: mid.x + n.x * side * 24 * dpx, y: mid.y + n.y * side * 24 * dpx };
          return (
            <g key={m.id}>
              <DimLine
                a={m.a}
                b={m.b}
                off={0}
                label={formatLength(len)}
                px={dpx}
                ext={false}
                bold
              />
              <g pointerEvents="none" fill={ACCENT}>
                <circle cx={m.a.x} cy={m.a.y} r={3 * px} />
                <circle cx={m.b.x} cy={m.b.y} r={3 * px} />
              </g>
              {len / dpx >= 34 && (
                <Tag
                  x={mid.x}
                  y={mid.y - side * 20 * dpx}
                  text={`dx ${dx.toFixed(2)}  dy ${dy.toFixed(2)}`}
                  u={u}
                  size={0.16}
                  fill={ACCENT}
                />
              )}
              <ChipButton
                x={at.x - 56 * px}
                y={at.y}
                width={104}
                label="Keep in plan"
                title="Keep this distance in the plan"
                onPress={() => keep(m.id)}
                px={px}
                touch={touch}
              />
              <ChipButton
                x={at.x + 22 * px}
                y={at.y}
                width={26}
                label="x"
                title="Remove this measure"
                onPress={() => set({ measures: measures.filter((x) => x.id !== m.id) })}
                px={px}
                touch={touch}
              />
            </g>
          );
        })}
      {areas
        .filter((a) => a.level === activeLevel)
        .map((a) => (
          <KeptArea
            key={a.id}
            a={a}
            u={u}
            px={px}
            touch={touch}
            onRemove={() => set({ areas: areas.filter((x) => x.id !== a.id) })}
          />
        ))}
    </>
  );
}

function KeptArea({
  a,
  u,
  px,
  touch,
  onRemove,
}: {
  a: Area;
  u: number;
  px: number;
  touch: number;
  onRemove: () => void;
}) {
  const c = polygonCentroid(a.pts);
  return (
    <g>
      <polygon
        points={pointsOf(a.pts)}
        fill={ACCENT}
        fillOpacity={0.1}
        stroke={ACCENT}
        strokeWidth={1.5 * px}
        strokeLinejoin="round"
        pointerEvents="none"
      />
      <Tag x={c.x} y={c.y - 4 * px} text={areaText(a.pts)} u={u} fill={ACCENT} />
      <ChipButton
        x={c.x}
        y={c.y + 18 * px}
        width={26}
        label="x"
        title="Remove this area"
        onPress={onRemove}
        px={px}
        touch={touch}
      />
    </g>
  );
}
