'use client';
import { useMemo, type ReactNode } from 'react';
import { chooseLayer, useActiveLayerKeys } from '@/features/live/application/use-layer-choice';
import {
  HEAT_MAPS_NEED_SENSORS,
  overlayKey,
  overlaySection,
  parseLayerKey,
  SECTIONS,
  STATIC_LAYERS,
  type LayerKey,
  type StaticLayer,
} from '@/features/live/application/layer-choice.utils';
import {
  HEAT_METRICS,
  noSensorsText,
  sensorCounts,
  type HeatMetric,
} from '@/features/live/domain/heatmap.utils';
import { HeatColours, HeatLegendBody } from '@/features/live/presentation/heat-legend-body';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import {
  useOverlayRegistry,
  type OverlayLayerDef,
} from '@/features/time-machine/application/overlay-layer.registry';
import { useOverlayMode } from '@/features/time-machine/application/use-overlay-layer';
import OverlayLegendBody from '@/features/time-machine/presentation/overlay-legend';
import { OverlayControls } from '@/features/time-machine/presentation/overlay-options';
import './layers-overlay-tab.css';

type RowProps = {
  label: string;
  hint: string;
  on: boolean;
  disabled?: boolean;
  onSelect: () => void;
  /** Under the row while it is on: the layer's key, then its Options. */
  children?: ReactNode;
};

/** One choice of the list: a radio dot, the name, one line of what it shows (or why it cannot) and, while on, its key and Options. */
function Row({ label, hint, on, disabled, onSelect, children }: RowProps) {
  return (
    <li className="lyr" data-on={on}>
      <button
        type="button"
        className="lyr-row"
        aria-pressed={on}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onSelect}
      >
        <span className="lyr-dot" aria-hidden />
        <span className="lyr-text">
          {label}
          <small>{hint}</small>
        </span>
      </button>
      {on && children && <div className="lyr-body">{children}</div>}
    </li>
  );
}

/** The layer's own settings, closed until asked for. */
function Options({ children }: { children: ReactNode }) {
  return (
    <details className="lyr-opts">
      <summary>Options</summary>
      {children}
    </details>
  );
}

function StaticRow({
  layer,
  on,
  counts,
}: {
  layer: StaticLayer;
  on: boolean;
  counts: Record<HeatMetric, number>;
}) {
  const { kind, id } = parseLayerKey(layer.key);
  const select = () => chooseLayer(layer.key);
  if (kind !== 'heat')
    return <Row label={layer.label} hint={layer.hint} on={on} onSelect={select} />;
  const metric = id as HeatMetric;
  const none = counts[metric] === 0;
  if (metric === 'noise' && none && !on) return null; // a plan with no sound sensor has no Noise row
  return (
    <Row
      label={layer.label}
      hint={none ? noSensorsText(metric) : layer.hint}
      on={on}
      disabled={none}
      onSelect={select}
    >
      <HeatLegendBody metric={metric} />
      <Options>
        <HeatColours metric={metric} />
      </Options>
    </Row>
  );
}

function OverlayLegendOf({ def }: { def: OverlayLayerDef }) {
  const legend = def.useLegend?.() ?? null;
  return legend ? <OverlayLegendBody legend={legend} /> : null;
}

function OverlayRow({ def, planId, on }: { def: OverlayLayerDef; planId: number; on: boolean }) {
  const available = def.useAvailable?.() ?? true; // a circuit layer with no fuse box has nothing to show
  const mode = useOverlayMode(def);
  if (!available) return null;
  const off = mode === 'off';
  const hint = off
    ? 'Not available on this graphics level'
    : on && mode === 'static'
      ? `${def.hint ?? ''} (a still picture on this graphics level)`.trim()
      : (def.hint ?? '');
  return (
    <Row
      label={def.label}
      hint={hint}
      on={on && !off}
      disabled={off}
      onSelect={() => chooseLayer(overlayKey(def.id))}
    >
      <OverlayLegendOf def={def} />
      <Options>
        <OverlayControls def={def} planId={planId} />
      </Options>
    </Row>
  );
}

/**
 * The Overlay tab of the Layers sheet: one list, "Show on the house", one choice at a time: None, then Climate, People, Energy and utilities and Analysis.
 * The heat maps and the live layers come first in a section, then the registered layers (src/features/time-machine/application/overlay-layer.registry.ts); a section with nothing to show hides itself.
 */
export default function OverlayTab() {
  const keys = useActiveLayerKeys();
  const planId = useActivePlan((s) => s.id);
  const layers = useOverlayRegistry((s) => s.layers);
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const counts = useMemo(() => sensorCounts(plan, states), [plan, states]);
  const isOn = (k: LayerKey) => keys.includes(k);
  const anyGreyed = HEAT_METRICS.some((m) => m !== 'noise' && counts[m] === 0);
  return (
    <div className="lyo">
      <ul className="lyr-list" aria-label="Show on the house">
        <Row
          label="None"
          hint="Show the house as it is"
          on={keys.length === 0}
          onSelect={() => chooseLayer(null)}
        />
      </ul>
      {SECTIONS.map((section) => (
        <section key={section.id} className="lyr-sec" aria-label={section.label}>
          <h3 className="lyr-cap">{section.label}</h3>
          <ul className="lyr-list">
            {STATIC_LAYERS.filter((l) => l.section === section.id).map((l) => (
              <StaticRow key={l.key} layer={l} on={isOn(l.key)} counts={counts} />
            ))}
            {planId &&
              layers
                .filter((def) => overlaySection(def) === section.id)
                .map((def) => (
                  <OverlayRow
                    key={def.id}
                    def={def}
                    planId={planId}
                    on={isOn(overlayKey(def.id))}
                  />
                ))}
          </ul>
          {section.id === 'climate' && anyGreyed && (
            <p className="lyo-note">{HEAT_MAPS_NEED_SENSORS}</p>
          )}
        </section>
      ))}
      <p className="lyo-note">
        One layer at a time. Strength and other settings are under Options.
      </p>
    </div>
  );
}
