'use client';
import { XIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { useExploded } from '@/core/lib/exploded.store';
import { EXPLODED_MODES, type ExplodedMode } from '@/core/lib/exploded.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { sortedLevels } from '@/features/plans/domain/levels.utils';
import { roofOf } from '@/features/plans/domain/roof.utils';
import { LAYERS, layerLabel, modeFor } from '@/features/scene3d/domain/exploded.utils';
import './exploded-bar.css';

const MODE_LABEL: Record<ExplodedMode, string> = { levels: 'Levels', layers: 'Layers' };

/** What the chips can focus: the storeys in Levels, the layers in Layers (a storey has no roof but the top one, so Roof is one chip for the house). */
function useParts(mode: ExplodedMode): { key: string; label: string }[] {
  const raw = useStore((s) => s.plan.levels);
  const building = useStore((s) => s.plan.building);
  return useMemo(() => {
    const levels = sortedLevels({ levels: raw });
    return modeFor(mode, levels.length) === 'levels'
      ? levels.map((l) => ({ key: l.id, label: l.name }))
      : LAYERS.map((l) => ({ key: l, label: layerLabel(l, !!roofOf({ building })) }));
  }, [mode, raw, building]);
}

/**
 * The control of the exploded view, shown while the house is lifted apart: the mode (Levels or Layers; a one storey plan only has Layers), the slider of how far, a chip per storey or
 * layer to look at it alone, and Done. The editors wait while the house is apart (the pointer would hit the lifted pieces where the editors expect the assembled ones), and the bar says so.
 */
export default function ExplodedBar() {
  const amount = useExploded((s) => s.amount);
  const mode = useExploded((s) => s.mode);
  const focus = useExploded((s) => s.focus);
  const view = useStore((s) => s.view);
  const several = useStore((s) => sortedLevels(s.plan).length > 1);
  const parts = useParts(mode);
  if (amount <= 0) return null;
  const shown = modeFor(mode, several ? 2 : 1);
  const { setAmount, setMode, setFocus } = useExploded.getState();
  return (
    <div className="hud room-bar exploded-bar" role="toolbar" aria-label="Exploded view">
      <span className="room-bar-tag">Exploded</span>
      {several && (
        <div className="exploded-parts" role="group" aria-label="Explode by">
          {EXPLODED_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className="room-bar-chip"
              aria-pressed={shown === m}
              onClick={() => setMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}
      <input
        className="exploded-range"
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={amount}
        aria-label="How far apart"
        onChange={(e) => setAmount(Number(e.target.value))}
      />
      <div className="exploded-parts" role="group" aria-label="Look at one part">
        {parts.map((p) => (
          <button
            key={p.key}
            type="button"
            className="room-bar-chip"
            aria-pressed={focus === p.key}
            title={focus === p.key ? 'Show everything again' : `Show only ${p.label.toLowerCase()}`}
            onClick={() => setFocus(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {view !== 'live' && (
        <span className="exploded-note" role="status">
          View only while apart
        </span>
      )}
      <button
        type="button"
        className="room-bar-exit"
        onClick={() => setAmount(0)}
        aria-label="Put the house back together"
        title="Put the house back together (O)"
      >
        <XIcon size={14} />
        <span>Done</span>
      </button>
    </div>
  );
}
