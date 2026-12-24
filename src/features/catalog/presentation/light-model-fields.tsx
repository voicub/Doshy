'use client';
import { Step, toCm, toM } from '@/core/components/ui/step-field';
import {
  emitterPreset,
  isLightRole,
  LIGHT_ROLES,
  reseatLight,
} from '@/features/catalog/domain/light-model-role.utils';
import type { LightSpec } from '@/features/catalog/domain/light-spec.model';
import type { GlowCandidate } from '@/features/models/domain/model-tint-apply.utils';
import { cleanHex } from '@/features/models/domain/model-tint.utils';
import './light-model-fields.css';

type Dims = { w: number; d: number; h: number };

type Props = {
  light: LightSpec;
  /** Keys of the glowing materials. */
  glow: readonly string[];
  /** The piece's size in metres: the emitter stays inside it. */
  dims: Dims;
  /** The model's materials a light can make glow; null while they are being read. */
  materials: readonly GlowCandidate[] | null;
  onChange: (light: LightSpec, glow: string[]) => void;
};

const SHIMMER = 1; // the gentle fairy-light pace (Part.twinkle)

/**
 * The Light section of a model that is a light: its role, where the emitter sits inside the model (numbers in centimetres from the model's middle on the floor, and Top,
 * Centre and Bottom presets), the colour, the intensity and which materials glow. Used by the import form and by the inspector of a placed model light.
 */
export default function LightModelFields({ light, glow, dims, materials, onChange }: Props) {
  const set = (patch: Partial<LightSpec>) => onChange({ ...light, ...patch }, [...glow]);
  const role = LIGHT_ROLES.find((r) => r.id === light.role);
  const toggle = (key: string, on: boolean) =>
    onChange(light, on ? [...glow, key] : glow.filter((k) => k !== key));
  const halfW = toCm(dims.w) / 2;
  const halfD = toCm(dims.d) / 2;
  return (
    <div className="lm">
      <label className="field">
        <span className="label">Light type</span>
        <select
          value={light.role ?? 'floor'}
          onChange={(e) =>
            isLightRole(e.target.value) &&
            onChange(reseatLight(light, e.target.value, dims.h), [...glow])
          }
        >
          {LIGHT_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {role && <small className="field-note">{role.help}</small>}

      <span className="label">Where the light is</span>
      <div className="lm-grid">
        <Step
          label="Light sideways (X)"
          value={toCm(light.x ?? 0)}
          min={-halfW}
          max={halfW}
          step={1}
          onChange={(v) => set({ x: toM(v) })}
        />
        <Step
          label="Light height (Y)"
          value={toCm(light.y)}
          min={0}
          max={toCm(dims.h)}
          step={1}
          onChange={(v) => set({ y: toM(v) })}
        />
        <Step
          label="Light depth (Z)"
          value={toCm(light.z ?? 0)}
          min={-halfD}
          max={halfD}
          step={1}
          onChange={(v) => set({ z: toM(v) })}
        />
      </div>
      <div className="lm-presets" role="group" aria-label="Light height presets">
        {(['top', 'centre', 'bottom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            className="btn"
            onClick={() => set(emitterPreset(p, dims.h))}
          >
            {p === 'top' ? 'Top' : p === 'centre' ? 'Centre' : 'Bottom'}
          </button>
        ))}
      </div>

      <div className="lm-grid">
        <label className="field">
          <span className="label">Colour when the light gives none</span>
          <input
            type="color"
            className="lm-colour"
            value={cleanHex(light.color) ?? '#ffd9a0'}
            onChange={(e) => set({ color: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">{`Brightness share ${Math.round((light.k ?? 1) * 100)}%`}</span>
          <input
            type="range"
            min={0.2}
            max={2}
            step={0.1}
            value={light.k ?? 1}
            onChange={(e) => set({ k: Number(e.target.value) })}
          />
        </label>
      </div>
      <label className="pi-check">
        <input
          type="checkbox"
          checked={!!light.twinkle}
          onChange={(e) => set({ twinkle: e.target.checked ? SHIMMER : 0 })}
        />{' '}
        Shimmers like fairy lights or a candle
      </label>

      <span className="label">Glowing materials</span>
      {materials === null ? (
        <small className="field-note">Reading the materials...</small>
      ) : materials.length === 0 ? (
        <small className="field-note">This model has no material that can glow.</small>
      ) : (
        <ul className="lm-list">
          {materials.map((m) => (
            <li key={m.key}>
              <label className="pi-check">
                <input
                  type="checkbox"
                  checked={glow.includes(m.key)}
                  onChange={(e) => toggle(m.key, e.target.checked)}
                />
                <span className="lm-chip" style={{ backgroundColor: m.hex }} aria-hidden />
                <span className="lm-name">{m.key}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <small className="field-note">
        The ticked materials take the colour and brightness of the linked Home Assistant light, and
        go dark when it is off. Link the light in Link mode.
      </small>
    </div>
  );
}
