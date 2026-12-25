'use client';
import { useState } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import {
  SKIN_OFF,
  normaliseTurn,
  type SkinMaterial,
  type SkinProjection,
} from '@/features/models/domain/model-skin.utils';
import {
  REP_SLIDER,
  repText,
  repToSlider,
  sliderToRep,
  withProjection,
  withRep,
  type UvHealth,
} from '@/features/models/domain/skin-controls.utils';
import type { SkinEdit } from '@/features/plan-editor/application/use-skin-edit';

const TURNS = [0, 90, 180, 270] as const;
const PROJECTIONS: readonly { id: SkinProjection; label: string }[] = [
  { id: 'uv', label: "Use the model's own mapping" },
  { id: 'box', label: 'Project from the box' },
];

type SliderProps = {
  label: string;
  text: string;
  min: number;
  max: number;
  step: number;
  value: number;
  drag: SkinEdit['drag'];
  onChange: (v: number) => void;
};

function Slider({ label, text, min, max, step, value, drag, onChange }: SliderProps) {
  return (
    <label className="tx-slider">
      <MonoLabel>
        {label}: {text}
      </MonoLabel>
      <input
        type="range"
        className="rng"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        {...drag}
      />
    </label>
  );
}

type Props = {
  mat: SkinMaterial;
  uv: UvHealth;
  /** Real size in metres of one picture of this texture (a Poly Haven header or a look's tile), for the box mapping's start size. */
  scaleM?: number;
  drag: SkinEdit['drag'];
  onChange: (next: SkinMaterial) => void;
  onReset: () => void;
};

/**
 * What a chosen texture can be adjusted by: how often it repeats (X and Y linked), its turn, its position, whether the model's own lighting detail stays, and how it
 * is mapped on the model. Every change is one `onChange` with the whole new skin of the material; a slider drag is one undo step (`drag`).
 */
export default function SkinControls({ mat, uv, scaleM, drag, onChange, onReset }: Props) {
  const proj: SkinProjection = mat.proj ?? 'uv';
  const rep = mat.rep ?? [1, 1];
  const off = mat.off ?? [0, 0];
  const [linked, setLinked] = useState(rep[0] === rep[1]);
  const turn = normaliseTurn(mat.rot ?? 0);
  const repLabel = proj === 'box' ? 'Size' : 'Pictures across';
  const set = (patch: Partial<SkinMaterial>) => onChange({ ...mat, ...patch });
  const bad = uv !== 'ok' && proj === 'uv';

  const repSlider = (axis: 0 | 1, label: string) => (
    <Slider
      label={label}
      text={repText(rep[axis], proj)}
      {...REP_SLIDER}
      value={repToSlider(rep[axis], proj)}
      drag={drag}
      onChange={(v) => onChange(withRep(mat, axis, sliderToRep(v, proj), linked))}
    />
  );
  const offSlider = (axis: 0 | 1, label: string) => (
    <Slider
      label={label}
      text={off[axis].toFixed(2)}
      min={SKIN_OFF.min}
      max={SKIN_OFF.max}
      step={0.01}
      value={off[axis]}
      drag={drag}
      onChange={(v) => set({ off: axis === 0 ? [v, off[1]] : [off[0], v] })}
    />
  );

  return (
    <div className="tx-controls">
      {bad && (
        <p className="tx-note" role="status">
          {uv === 'missing'
            ? 'This material has no picture mapping of its own, so a texture would look smeared.'
            : "This material's own picture mapping is squashed to a point, so a texture would look smeared."}
          <button
            type="button"
            className="btn"
            onClick={() => onChange(withProjection(mat, 'box', scaleM))}
          >
            Use box mapping
          </button>
        </p>
      )}
      <div className="tx-seg" role="group" aria-label="How the picture is mapped">
        {PROJECTIONS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="btn"
            aria-pressed={proj === p.id}
            onClick={() => proj !== p.id && onChange(withProjection(mat, p.id, scaleM))}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="tx-seg" role="group" aria-label="Repeat">
        <button
          type="button"
          className="btn"
          aria-pressed={linked}
          onClick={() => {
            setLinked(!linked);
            if (!linked) onChange(withRep(mat, 0, rep[0], true)); // linking brings Y to X
          }}
        >
          Keep X and Y together
        </button>
      </div>
      {linked ? (
        repSlider(0, repLabel)
      ) : (
        <>
          {repSlider(0, `${repLabel} (X)`)}
          {repSlider(1, `${repLabel} (Y)`)}
        </>
      )}

      <div className="tx-seg" role="group" aria-label="Turn the picture">
        {TURNS.map((t) => (
          <button
            key={t}
            type="button"
            className="btn"
            aria-pressed={turn === normaliseTurn(t)}
            onClick={() => set({ rot: normaliseTurn(t) })}
          >
            {t}&deg;
          </button>
        ))}
      </div>
      <Slider
        label="Rotation"
        text={`${turn}\u00b0`}
        min={-180}
        max={180}
        step={1}
        value={turn}
        drag={drag}
        onChange={(v) => set({ rot: v })}
      />
      {offSlider(0, 'Offset X')}
      {offSlider(1, 'Offset Y')}

      <label className="tx-check">
        <input
          type="checkbox"
          checked={mat.keep === true}
          onChange={(e) => {
            const { keep: _drop, ...rest } = mat;
            onChange(e.target.checked ? { ...rest, keep: true } : rest);
          }}
        />
        Keep the original lighting detail
      </label>
      <div className="tx-actions">
        <button type="button" className="btn" onClick={onReset}>
          Reset
        </button>
      </div>
    </div>
  );
}
