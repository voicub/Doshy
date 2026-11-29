'use client';
import type { ReactNode } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';

export type Choice<T extends string> = {
  value: T;
  label: string;
  /** plain words: shown as the tooltip and, for the chosen one, under the group */
  hint?: string;
  /** a small picture of the choice: tiles instead of plain buttons */
  art?: ReactNode;
};

/**
 * One choice out of a few, as a row of buttons (`mc-seg`) or, when the choices carry `art`, as picture tiles (`ml-tiles`). A radio group: one pressed at a time, the
 * chosen one's hint is shown below.
 */
export default function MobileChoice<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (v: T) => void;
}) {
  const tiles = choices.some((c) => c.art);
  const hint = choices.find((c) => c.value === value)?.hint;
  return (
    <div className="mc-size" role="radiogroup" aria-label={label}>
      <MonoLabel>{label}</MonoLabel>
      <div className={tiles ? 'ml-tiles' : 'mc-seg'}>
        {choices.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={value === c.value}
            title={c.hint}
            className={tiles ? 'ml-tile' : undefined}
            onClick={() => onChange(c.value)}
          >
            {c.art}
            {tiles ? <span>{c.label}</span> : c.label}
          </button>
        ))}
      </div>
      {hint && <small className="field-note">{hint}</small>}
    </div>
  );
}
