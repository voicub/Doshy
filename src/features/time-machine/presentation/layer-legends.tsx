'use client';
import {
  useActiveOverlays,
  type ActiveOverlay,
} from '@/features/time-machine/application/use-overlay-layer';
import type { OverlayLegend } from '@/features/time-machine/application/overlay-layer.registry';
import './layers-panel.css';

function Legend({ legend }: { legend: OverlayLegend }) {
  const { ramp } = legend;
  const gradient = ramp?.length
    ? `linear-gradient(90deg, ${ramp.map((s, i) => `${s.color} ${Math.round((i / Math.max(1, ramp.length - 1)) * 100)}%`).join(', ')})`
    : undefined;
  return (
    <div className="hud lg-strip brackets">
      <span className="lg-title">
        {legend.title}
        {legend.unit ? ` (${legend.unit})` : ''}
      </span>
      {gradient && (
        <>
          <div className="lg-ramp" style={{ background: gradient }} />
          <div className="lg-scale">
            {ramp?.map((s) => (
              <span key={s.value}>{s.label ?? s.value}</span>
            ))}
          </div>
        </>
      )}
      {legend.items && (
        <div className="lg-items">
          {legend.items.map((it) => (
            <span key={it.label}>
              <i style={{ background: it.color }} />
              {it.label}
            </span>
          ))}
        </div>
      )}
      {legend.note && <p className="lg-note">{legend.note}</p>}
    </div>
  );
}

function LayerLegend({ layer }: { layer: ActiveOverlay }) {
  const legend = layer.def.useLegend?.() ?? null;
  return legend ? <Legend legend={legend} /> : null;
}

/** The colour keys of the layers that are on, stacked above the Layers button. */
export default function LayerLegends() {
  const active = useActiveOverlays();
  if (!active.length) return null;
  return (
    <div className="lg-stack">
      {active.map((l) => (
        <LayerLegend key={l.def.id} layer={l} />
      ))}
    </div>
  );
}
