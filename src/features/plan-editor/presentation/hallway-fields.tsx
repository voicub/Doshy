'use client';
import type { ReactNode } from 'react';
import { useColourDrag } from '@/features/plan-editor/application/use-colour-drag';
import Segmented from '@/core/components/ui/segmented';
import MonoLabel from '@/core/components/ui/mono-label';
import type { Swatch } from '@/features/polyhaven/domain/materials.utils';
import { setHallLookIn } from '@/features/plan-editor/domain/plan-ops-hallway.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { HallwayLook } from '@/features/plans/domain/plan.model';

/** Change the corridor look as one undo step (the Building panel's controls all go through here). */
export const setHallway = (patch: HallwayLook): void =>
  useStore.getState().editPlan((plan) => setHallLookIn(plan, patch));

/** A colour row for the corridor: the named swatches, optionally one for "the usual" (no colour saved), and any colour from the system picker (a drag in it is one undo step). */
export function HallColour({
  label,
  value,
  swatches,
  fallback,
  usual,
  onChange,
}: {
  label: string;
  /** the colour in use; null = the usual one */
  value: string | null;
  swatches: readonly Swatch[];
  /** what the picker shows while nothing is chosen */
  fallback: string;
  /** name of the "no colour chosen" swatch (a colour field that can go back to its default) */
  usual?: string;
  onChange: (hex: string | undefined) => void;
}) {
  const { drag, close } = useColourDrag((hex) => onChange(hex), true);
  const custom = !!value && !swatches.some((s) => s.c === value.toLowerCase());
  return (
    <div className="hall-row">
      <MonoLabel>{label}</MonoLabel>
      <div className="swatches" role="group" aria-label={label}>
        {usual && (
          <button
            type="button"
            className="swatch swatch-none"
            aria-pressed={value === null}
            aria-label={usual}
            title={usual}
            onClick={() => onChange(undefined)}
          />
        )}
        {swatches.map((s) => (
          <button
            key={s.name}
            type="button"
            className="swatch"
            style={{ background: s.c }}
            aria-pressed={value?.toLowerCase() === s.c}
            aria-label={s.name}
            title={s.name}
            onClick={() => onChange(s.c)}
          />
        ))}
        <input
          type="color"
          className={custom ? 'swatch-custom is-set' : 'swatch-custom'}
          value={value ?? fallback}
          onChange={(e) => drag(e.target.value)}
          onBlur={close}
          aria-label={`Pick any colour for ${label.toLowerCase()}`}
          title="Any colour"
        />
      </div>
    </div>
  );
}

/** A yes or no choice as two buttons: big enough for a finger, and a real toggle for a keyboard. */
export function OnOff({
  label,
  value,
  on = 'On',
  off = 'Off',
  onChange,
}: {
  label: string;
  value: boolean;
  on?: string;
  off?: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="hall-row">
      <MonoLabel>{label}</MonoLabel>
      <Segmented
        label={label}
        value={value ? on : off}
        options={[on, off]}
        onChange={(v) => onChange(v === on)}
      />
    </div>
  );
}

/** One of several named choices. */
export function Choice<T extends string>({
  label,
  value,
  options,
  names,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  names: Record<T, string>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="hall-row">
      <MonoLabel>{label}</MonoLabel>
      <Segmented
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        format={(o) => names[o]}
        className="hall-seg"
      />
    </div>
  );
}

/** A folded part of the corridor settings. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="hall-section">
      <summary>{title}</summary>
      <div className="hall-body">{children}</div>
    </details>
  );
}
