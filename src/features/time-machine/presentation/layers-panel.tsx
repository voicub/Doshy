'use client';
import { useCallback, useRef, useState } from 'react';
import { StackIcon } from '@phosphor-icons/react';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import {
  GROUP_LABEL,
  OVERLAY_GROUPS,
  useOverlayRegistry,
  type OverlayLayerDef,
} from '@/features/time-machine/application/overlay-layer.registry';
import {
  DEFAULT_OPACITY,
  useOverlayLayers,
  usePlanLayers,
} from '@/features/time-machine/application/overlay-layers.store';
import { useOverlayMode } from '@/features/time-machine/application/use-overlay-layer';
import { useDismiss } from '@/core/hooks/use-dismiss';
import MonoLabel from '@/core/components/ui/mono-label';
import './layers-panel.css';

function LayerRow({ def, planId }: { def: OverlayLayerDef; planId: number }) {
  const { on, opacity } = usePlanLayers();
  const toggle = useOverlayLayers((s) => s.toggle);
  const setOpacity = useOverlayLayers((s) => s.setOpacity);
  const mode = useOverlayMode(def);
  const available = def.useAvailable?.() ?? true;
  if (!available) return null;
  const isOn = on.includes(def.id) && mode !== 'off';
  const Icon = def.icon;
  const value = opacity[def.id] ?? DEFAULT_OPACITY;
  return (
    <li className="lp-item" data-on={isOn}>
      <button
        type="button"
        className="lp-row"
        aria-pressed={isOn}
        disabled={mode === 'off'}
        onClick={() => toggle(planId, def.id, def.group)}
      >
        <Icon size={18} />
        <span className="lp-text">
          {def.label}
          <small>
            {mode === 'off'
              ? 'Not available on this graphics level'
              : mode === 'static'
                ? `${def.hint ?? ''} (still picture on this graphics level)`.trim()
                : (def.hint ?? '')}
          </small>
        </span>
        <span className="lp-switch" aria-hidden />
      </button>
      {isOn && (
        <div className="lp-body">
          <label className="lp-opacity">
            <span>Strength</span>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(value * 100)}
              aria-label={`${def.label} strength`}
              onChange={(e) => setOpacity(planId, def.id, Number(e.target.value) / 100)}
            />
          </label>
          {def.Controls && <def.Controls />}
        </div>
      )}
    </li>
  );
}

/** The grouped list of registered layers: toggle, strength, the layer's own controls. Used by the popover and by the compact menu. */
export function LayersList() {
  const layers = useOverlayRegistry((s) => s.layers);
  const planId = useActivePlan((s) => s.id);
  if (!planId) return null;
  if (!layers.length) return <p className="lp-empty">No layers are installed.</p>;
  return (
    <div className="lp-list">
      {OVERLAY_GROUPS.map((g) => {
        const inGroup = layers.filter((l) => l.group === g);
        return inGroup.length ? (
          <section key={g} aria-label={GROUP_LABEL[g]}>
            <MonoLabel>{GROUP_LABEL[g]}</MonoLabel>
            <ul>
              {inGroup.map((def) => (
                <LayerRow key={def.id} def={def} planId={planId} />
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

/** The Layers button of the Live view; opens a panel above it. Hidden while no layer is registered. */
export default function LayersMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, close);
  const count = useOverlayRegistry((s) => s.layers.length);
  const active = usePlanLayers().on.length;
  if (!count) return null;
  return (
    <div className="lp-menu" ref={root}>
      {open && (
        <div className="hud lp-panel brackets" role="dialog" aria-label="Layers">
          <LayersList />
        </div>
      )}
      <button
        type="button"
        className="hud lp-btn"
        aria-pressed={open}
        aria-expanded={open}
        title="Layers: heat, circuits, pipes, Wi-Fi, people"
        onClick={() => setOpen(!open)}
      >
        <StackIcon size={18} />
        <span>Layers</span>
        {active > 0 && <b className="lp-count">{active}</b>}
      </button>
    </div>
  );
}
