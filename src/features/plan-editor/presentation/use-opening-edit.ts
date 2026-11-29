import { useState } from 'react';
import { openingEnd, openingStart } from '@/features/plan-editor/domain/plan-ops-openings.utils';
import { styleOf, styleSize } from '@/features/plans/domain/openings.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Opening } from '@/features/plans/domain/plan.model';

/** An opening counts as clamped when a value ended up this far (metres) from what was typed. */
const CLAMP_EPS = 0.005;
export type DimKey = 'Width' | 'Height' | 'Sill' | 'From start' | 'From end';

export type Hand = 'left' | 'right';
export type Edit = (p: Partial<Opening>, watch: DimKey[]) => void;

/** The opening's measurements by name, as the fields show them. */
const dimsOf = (x: Opening, len: number): Record<DimKey, number> => ({
  Width: x.width,
  Height: x.height,
  Sill: x.sill,
  'From start': openingStart(x, len),
  'From end': openingEnd(x, len),
});

/** Editing an opening: apply an edit, then compare what the store kept with what was asked for and flag anything it had to clamp. */
export function useOpeningEdit(o: Opening, len: number) {
  const patch = useStore((s) => s.patch);
  const [note, setNote] = useState<string | null>(null);
  const edit: Edit = (p, watch) => {
    const asked = dimsOf({ ...o, ...p }, len);
    patch('opening', o.id, p);
    const kept = dimsOf(useStore.getState().plan.openings.find((x) => x.id === o.id) ?? o, len);
    const off = watch.filter((k) => Math.abs(asked[k] - kept[k]) > CLAMP_EPS);
    setNote(
      off.length
        ? `Adjusted to fit: ${off.map((k) => `${k.toLowerCase()} ${asked[k].toFixed(2)} to ${kept[k].toFixed(2)} m`).join(', ')}.`
        : null,
    );
  };
  const flagged = (k: string) => !!note && note.includes(`${k.toLowerCase()} `);
  const reset = () => {
    patch('opening', o.id, styleSize(styleOf(o)));
    setNote(null);
  };
  return { note, edit, flagged, reset };
}
