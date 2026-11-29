'use client';
import { useId, useState } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';

const HEX = /^#[0-9a-f]{6}$/i;

/** `#abc` and `abc` become `#aabbcc`; anything else that is not six hex digits is null. */
export function normaliseHex(text: string): string | null {
  const t = text.trim().replace(/^#?/, '#').toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(t)) return `#${t[1]}${t[1]}${t[2]}${t[2]}${t[3]}${t[3]}`;
  return HEX.test(t) ? t : null;
}

/**
 * One colour: a swatch that opens the system colour picker, a hex box (applied when you leave it or press Enter) and an optional row of quick swatches.
 * `note` is a plain-words line under it (for example a contrast warning).
 */
export default function MobileColorField({
  label,
  value,
  swatches,
  note,
  onChange,
}: {
  label: string;
  value: string;
  swatches?: readonly string[];
  note?: string;
  onChange: (hex: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const commit = () => {
    const hex = normaliseHex(text);
    if (!hex) return setText(value);
    setText(hex);
    if (hex !== value) onChange(hex);
  };
  return (
    <div className="mc-color">
      <label htmlFor={id}>
        <MonoLabel>{label}</MonoLabel>
      </label>
      <div className="mc-color-row">
        <input
          type="color"
          className="mc-color-pick"
          value={HEX.test(value) ? value : '#000000'}
          aria-label={`${label}, pick a colour`}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          id={id}
          type="text"
          className="mc-color-hex"
          value={text}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-label={`${label}, hex code`}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        {swatches && (
          <span className="mc-color-swatches">
            {swatches.map((c) => (
              <button
                key={c}
                type="button"
                className="mc-color-swatch"
                aria-label={`Use ${c}`}
                aria-pressed={c.toLowerCase() === value.toLowerCase()}
                style={{ background: c }}
                onClick={() => onChange(c)}
              />
            ))}
          </span>
        )}
      </div>
      {note && (
        <small className="field-note" role="status">
          {note}
        </small>
      )}
    </div>
  );
}
