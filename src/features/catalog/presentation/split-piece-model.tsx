'use client';
import { useState } from 'react';
import { ScissorsIcon } from '@phosphor-icons/react';
import { useCustom } from '@/features/catalog/application/custom.store';
import { SplitPartsDialog } from '@/features/catalog/presentation/split-parts-lazy';
import MonoLabel from '@/core/components/ui/mono-label';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';

/**
 * "Split this model" in the inspector of a placed model piece: opens the Split parts dialog with the placed piece, so "Replace this piece" swaps it for the parts
 * the owner chose in one undo step. Not for lights and curtains (they keep their role), and not for pieces whose model is missing.
 */
export default function SplitPieceModel({ item }: { item: Item }) {
  const [open, setOpen] = useState(false);
  const piece = useCustom((s) => s.pieces.find((p) => p.kind === item.kind));
  if (!piece?.model || piece.cloth || piece.light?.role) return null;
  return (
    <div className="field" role="group" aria-label="Split model">
      <MonoLabel>Parts</MonoLabel>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <ScissorsIcon size={14} /> Split this model
      </button>
      {open && (
        <SplitPartsDialog
          mode="piece"
          piece={piece}
          item={item}
          onClose={(placeKind) => {
            setOpen(false);
            if (placeKind) useStore.getState().setTool(`add:${placeKind}`);
          }}
        />
      )}
    </div>
  );
}
