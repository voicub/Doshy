'use client';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { LayerProps } from '@/features/plan-editor/domain/plan-layer.model';
import { Catcher } from '@/features/plan-editor/presentation/plan-tool-marks';
import { useLayerPointer } from '@/features/plan-editor/application/use-layer-pointer';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import { surveyOf } from '@/features/utilities-layers/domain/network.utils';
import { dbmColor } from '@/features/utilities-layers/domain/wifi-grid.utils';
import { accessPoints } from '@/features/utilities-layers/domain/wifi-model.utils';

/** The Wi-Fi survey tool of the plan editor: access points and the readings already taken (coloured by strength), and a tap sets where the next reading is for. */
export default function WifiSurveyTool({ plan, activeLevel, vb, px, touch }: LayerProps) {
  const { band, at, sample } = useInfraUi();
  const reach = Math.max(0.15, (touch > 1 ? 24 : 12) * px);
  const readings = surveyOf(plan).filter(
    (s) => s.band === band && (s.level ?? levelIdOf(plan, {})) === activeLevel,
  );
  const aps = accessPoints(plan).filter((a) => a.level === activeLevel);
  const handlers = useLayerPointer({
    defer: false,
    press: (p) => {
      const hit = readings.find((s) => Math.hypot(s.x - p.x, s.y - p.y) <= reach);
      if (hit) useInfraUi.getState().set({ sample: hit.id, at: null });
      else
        useInfraUi.getState().set({
          at: { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 },
          sample: null,
        });
    },
  });
  const r = Math.max(0.14, 9 * px);
  return (
    <>
      <g pointerEvents="none" aria-label="Wi-Fi readings">
        {aps.map((a) => (
          <g key={a.id}>
            <circle cx={a.x} cy={a.y} r={r * 1.3} fill="var(--accent)" opacity={0.9} />
            <text
              x={a.x}
              y={a.y - r * 1.8}
              fontSize={11 * px}
              textAnchor="middle"
              fill="currentColor"
            >
              {a.label}
            </text>
          </g>
        ))}
        {readings.map((s) => {
          const [cr, cg, cb] = dbmColor(s.dbm);
          return (
            <g key={s.id}>
              <circle
                cx={s.x}
                cy={s.y}
                r={s.id === sample ? r * 1.5 : r}
                fill={`rgb(${cr} ${cg} ${cb})`}
                stroke="currentColor"
                strokeWidth={(s.id === sample ? 3 : 1.5) * px}
              />
              <text
                x={s.x}
                y={s.y + r * 2.6}
                fontSize={11 * px}
                textAnchor="middle"
                fill="currentColor"
              >
                {s.dbm}
              </text>
            </g>
          );
        })}
        {at && (
          <g stroke="var(--accent)" strokeWidth={2 * px} fill="none">
            <circle cx={at.x} cy={at.y} r={r * 1.4} />
            <line x1={at.x - r * 2.2} y1={at.y} x2={at.x + r * 2.2} y2={at.y} />
            <line x1={at.x} y1={at.y - r * 2.2} x2={at.x} y2={at.y + r * 2.2} />
          </g>
        )}
      </g>
      <Catcher vb={vb} handlers={handlers} />
    </>
  );
}
