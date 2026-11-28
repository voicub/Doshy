'use client';
import { useId, useState } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';

/**
 * A number on a slider with its own number box, so a thumb is quick and an exact value is possible. The box applies when you leave it or press Enter
 * (applying on every key would clamp "1" up to the minimum before "12" could be typed). Values are whole numbers in pixels.
 */
export default function MobileSlider({
  label,
  value,
  min,
  max,
  unit = 'px',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(String(value));
  }
  const commit = () => {
    const n = Math.min(max, Math.max(min, Math.round(Number(text))));
    if (text.trim() === '' || !Number.isFinite(n)) return setText(String(value));
    setText(String(n));
    if (n !== value) onChange(n);
  };
  return (
    <div className="mc-slider">
      <label htmlFor={id}>
        <MonoLabel>{label}</MonoLabel>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-valuetext={`${value} ${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="mc-slider-num">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={text}
          aria-label={`${label}, exact value in ${unit}`}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        <small>{unit}</small>
      </span>
    </div>
  );
}
