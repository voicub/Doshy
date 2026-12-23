'use client';
import { useState } from 'react';
import { CubeIcon } from '@phosphor-icons/react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { swapProblem } from '@/features/catalog/domain/swap-piece-model.utils';
import { swapToModel } from '@/features/catalog/application/swap-piece-model.service';
import { SketchfabModelPick } from '@/features/models/presentation/sketchfab-lazy';
import { filterForPiece } from '@/features/models/domain/home-model-filters.utils';
import MonoLabel from '@/core/components/ui/mono-label';
import type { Item } from '@/features/plans/domain/plan.model';

const DONE = 'Replaced. Press undo to get your piece back.';

/**
 * "Use a real model for this piece": opens the Sketchfab finder (starting at the kind of piece this is) and, once a model is picked, swaps
 * the placed piece for it: same spot, turn, level and link, one undo step. Shown for plain standing pieces only (not cars, wall pieces, stairs ...).
 */
export default function SwapPieceModel({ item }: { item: Item }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const def = CATALOG[item.kind];
  if (!def || swapProblem(item, def)) return null;

  return (
    <div className="field" role="group" aria-label="Real model">
      <MonoLabel>Real model</MonoLabel>
      <button type="button" className="btn" disabled={busy} onClick={() => setOpen(true)}>
        <CubeIcon size={14} /> Use a real model for this piece
      </button>
      {note && (
        <p className={`field-note${note.bad ? ' warn' : ' ok'}`} role="status">
          {note.text}
        </p>
      )}
      {open && (
        <SketchfabModelPick
          title={`Find a model for ${def.label}`}
          initialFilter={filterForPiece(def.label, def.cat) ?? undefined}
          onPicked={(picked) => {
            setOpen(false);
            setBusy(true);
            setNote(null);
            void swapToModel(item.id, picked)
              .then((problem) => setNote(problem ? { text: problem, bad: true } : { text: DONE }))
              .finally(() => setBusy(false));
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
