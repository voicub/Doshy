'use client';
import MonoLabel from '@/core/components/ui/mono-label';
import type {
  SurfaceEdit,
  SurfacePatch,
} from '@/features/plan-editor/application/use-surface-edit';
import './surface-sliders.css';

const pct = (v: number) => `${Math.round(v * 100)}%`;

type Props = {
  /** Names the sliders for assistive tech when one panel shows several pairs ("Seat glossiness"). */
  name?: string;
  /** Roughness and metalness shown (0..1). */
  rough: number;
  metal: number;
  set: (patch: SurfacePatch) => void;
  drag: SurfaceEdit['drag'];
};

/** Glossiness (shown as 1 minus roughness, so the slider reads the way people think of it) and Metal, each 0 to 100 % in steps of 5. */
export default function SurfaceSliders({ name, rough, metal, set, drag }: Props) {
  const gloss = 1 - rough;
  const prefix = name ? `${name} ` : '';
  return (
    <div className="sf-sliders">
      <label className="sf-slider">
        <MonoLabel>{`${prefix}Glossiness ${pct(gloss)}`}</MonoLabel>
        <input
          type="range"
          className="rng"
          min={0}
          max={1}
          step={0.05}
          value={gloss}
          aria-valuetext={pct(gloss)}
          onChange={(e) => set({ rough: 1 - Number(e.target.value) })}
          {...drag}
        />
      </label>
      <label className="sf-slider">
        <MonoLabel>{`${prefix}Metal ${pct(metal)}`}</MonoLabel>
        <input
          type="range"
          className="rng"
          min={0}
          max={1}
          step={0.05}
          value={metal}
          aria-valuetext={pct(metal)}
          onChange={(e) => set({ metal: Number(e.target.value) })}
          {...drag}
        />
      </label>
    </div>
  );
}
