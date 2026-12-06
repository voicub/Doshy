'use client';
import { StackIcon } from '@phosphor-icons/react';
import { useActiveLayerKeys } from '@/features/live/application/use-layer-choice';
import {
  parseLayerKey,
  STATIC_LAYERS,
  type LayerKey,
} from '@/features/live/application/layer-choice.utils';
import { useHeatLegendChip } from '@/features/live/presentation/heat-legend-body';
import type { HeatMetric } from '@/features/live/domain/heatmap.utils';
import { useReplay } from '@/features/replay/application/replay.store';
import {
  useOverlayRegistry,
  type OverlayLayerDef,
} from '@/features/time-machine/application/overlay-layer.registry';
import { useLayersUi } from '@/features/time-machine/application/layers-ui.store';
import {
  legendChip,
  type LegendChipData,
} from '@/features/time-machine/domain/overlay-legend.utils';
import './layers-pill.css';

/** The short colour key beside the pill; a tap opens the sheet where the full key and the options are. */
function Chip({ data }: { data: LegendChipData }) {
  return (
    <button
      type="button"
      className="lchip"
      title="Open Layers"
      onClick={() => useLayersUi.getState().show('overlay')}
    >
      <span className="lchip-title">{data.title}</span>
      {data.gradient && (
        <>
          {data.low && <span className="lchip-end">{data.low}</span>}
          <i className="lchip-bar" style={{ background: data.gradient }} aria-hidden />
          {data.high && <span className="lchip-end">{data.high}</span>}
        </>
      )}
      {data.swatches?.map((s) => (
        <span key={s.label} className="lchip-sw">
          <i style={{ background: s.color }} aria-hidden />
          {s.label}
        </span>
      ))}
      {data.hint && <span className="lchip-end">{data.hint}</span>}
    </button>
  );
}

function HeatChip({ metric }: { metric: HeatMetric }) {
  return <Chip data={useHeatLegendChip(metric)} />;
}

function OverlayChip({ def }: { def: OverlayLayerDef }) {
  const legend = def.useLegend?.() ?? null;
  return <Chip data={legend ? legendChip(legend) : { title: def.label }} />;
}

function LayerChip({ layerKey }: { layerKey: LayerKey }) {
  const { kind, id } = parseLayerKey(layerKey);
  const def = useOverlayRegistry((s) =>
    kind === 'overlay' ? s.layers.find((l) => l.id === id) : undefined,
  );
  if (kind === 'heat') return <HeatChip metric={id as HeatMetric} />;
  if (kind === 'overlay') return def ? <OverlayChip def={def} /> : null;
  const live = STATIC_LAYERS.find((l) => l.key === layerKey);
  return live ? <Chip data={{ title: live.label }} /> : null;
}

/**
 * The one door to the layers of the Live view: a pill at the bottom of the screen, a count of what is on and, beside it (above it on the regular layout), the short colour key of the layer that is on. The pill comes first in the DOM, the keys after it.
 * It opens the Layers sheet (Overlay, Time, Events). It subscribes to three small values and nothing else: a layer that is off mounts nothing.
 */
export default function LayersPill() {
  const keys = useActiveLayerKeys();
  const open = useLayersUi((s) => s.open);
  const barOpen = useReplay((s) => s.open);
  const replaying = useReplay((s) => s.replaying);
  return (
    <div className="lpill">
      <button
        type="button"
        className="lpill-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Layers${keys.length ? `, ${keys.length} on` : ''}${replaying ? ', showing the past' : barOpen ? ', history bar open' : ''}`}
        data-replay={replaying || undefined}
        onClick={() => useLayersUi.getState().toggle()}
      >
        <StackIcon size={18} aria-hidden />
        <span>Layers</span>
        {keys.length > 0 && (
          <b className="lpill-count" aria-hidden>
            {keys.length}
          </b>
        )}
      </button>
      {keys.map((k) => (
        <LayerChip key={k} layerKey={k} />
      ))}
    </div>
  );
}
