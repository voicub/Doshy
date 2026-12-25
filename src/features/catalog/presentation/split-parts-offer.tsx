'use client';
import { useState } from 'react';
import { usePartsOffer } from '@/features/catalog/application/use-parts-offer';
import { SplitPartsDialog } from '@/features/catalog/presentation/split-parts-lazy';
import type { Template } from '@/features/models/domain/model-template.model';

/**
 * In the import form: when the model just read has several parts ("This model has 6 parts"), offers to keep them all (dismiss) or choose some. Choosing opens the
 * Split parts dialog in import mode; the chosen parts come back as a .glb that the form reads as if it had been picked, so name, size, light and credits carry on.
 */
export default function SplitPartsOffer({
  tpl,
  onKeep,
}: {
  tpl: Template;
  /** The chosen parts as a .glb file (the form reads it again). */
  onKeep: (glb: ArrayBuffer) => void;
}) {
  const detection = usePartsOffer(tpl);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (!detection || dismissed) return null;
  return (
    <div className="field" role="status">
      <p className="field-note">{`This model has ${detection.parts.length} parts: keep all or choose parts.`}</p>
      <div className="pi-row">
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          Choose parts...
        </button>
        <button type="button" className="btn" onClick={() => setDismissed(true)}>
          Keep all
        </button>
      </div>
      {open && (
        <SplitPartsDialog
          mode="import"
          tpl={tpl}
          detection={detection}
          onKeep={(glb) => {
            setOpen(false);
            setDismissed(true); // one choice per import: the new model is not offered again
            onKeep(glb);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
