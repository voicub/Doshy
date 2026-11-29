'use client';
export type Choice<T extends string> = { id: T; label: string };

/** A row of big buttons, one pressed: the choice a device gets in the scene. */
export function Choices<T extends string>({
  label,
  value,
  choices,
  onPick,
}: {
  label: string;
  value: T;
  choices: Choice<T>[];
  onPick: (id: T) => void;
}) {
  return (
    <div className="scn-choices" role="group" aria-label={label}>
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          className="scn-choice"
          aria-pressed={c.id === value}
          onClick={() => onPick(c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  track,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  track?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="scn-slider">
      <span className="label">{label}</span>
      <input
        type="range"
        className="rng scn-rng"
        min={min}
        max={max}
        step={step}
        value={value}
        style={track ? { background: track } : undefined}
        aria-valuetext={`${Math.round(value)}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="t-val scn-val">{`${Math.round(value)}${unit}`}</span>
    </label>
  );
}
