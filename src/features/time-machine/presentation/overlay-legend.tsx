'use client';
import type { OverlayLegend } from '@/features/time-machine/application/overlay-layer.registry';
import { legendTitle, rampGradient } from '@/features/time-machine/domain/overlay-legend.utils';
import './overlay-legend.css';

/**
 * The full colour key of an overlay layer, as plain content (no card): the title, the colour ramp with its numbers or the swatches, and the one sentence on what the colours mean.
 * The Layers sheet shows it under the layer that is on; the chip next to the Layers pill is the short form (`legendChip`, in the domain).
 */
export default function OverlayLegendBody({ legend }: { legend: OverlayLegend }) {
  const gradient = rampGradient(legend.ramp);
  return (
    <div className="olg" role="group" aria-label={`${legend.title} colours`}>
      <span className="olg-title">{legendTitle(legend)}</span>
      {gradient && (
        <>
          <div className="olg-ramp" style={{ background: gradient }} aria-hidden />
          <div className="olg-scale">
            {legend.ramp?.map((s) => (
              <span key={s.value}>{s.label ?? s.value}</span>
            ))}
          </div>
        </>
      )}
      {legend.items && (
        <ul className="olg-items">
          {legend.items.map((it) => (
            <li key={it.label}>
              <i style={{ background: it.color }} aria-hidden />
              {it.label}
            </li>
          ))}
        </ul>
      )}
      {legend.note && <p className="olg-note">{legend.note}</p>}
    </div>
  );
}
