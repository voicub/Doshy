'use client';
import { useCarFinder, type CarFinder } from '@/features/cars/application/use-car-finder';
import type { CarModelEntry } from '@/features/cars/domain/car-models.utils';
import type { CarSpec } from '@/features/cars/domain/cars.utils';
import PieceDialog from '@/core/components/ui/piece-dialog';
import { Fit } from './car-finder-fit';
import { FinderSearch } from './car-finder-search';
import './car-model-finder.css';

/** Step 2: the model is downloaded, simplified and checked. */
function Working({
  progress,
  onCancel,
}: {
  progress: CarFinder['progress'];
  onCancel: () => void;
}) {
  const pct = Math.round(progress.f * 100);
  return (
    <div className="cmf-work" role="status">
      <p>{progress.label}...</p>
      <div
        className="cmf-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Preparing the model"
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <p className="field-note">
        Big models take a minute: they are downloaded, simplified so the dashboard stays smooth, and
        checked.
      </p>
      <button type="button" className="btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

/**
 * "Make this car look exact": search real car models on Sketchfab (only ones that may be reused: CC0, CC BY, CC BY-SA), download one with the
 * owner's own token, optimise it, fit it to the catalogue car's real size and use it for every car of this model. The author and licence are kept with it.
 */
export default function CarModelFinder({
  spec,
  initial,
  onClose,
}: {
  spec: CarSpec;
  initial?: CarModelEntry;
  onClose: () => void;
}) {
  const finder = useCarFinder(spec, initial, onClose);
  const { step, draft } = finder;
  return (
    <PieceDialog title={`Make this car look exact: ${spec.label}`} onClose={onClose}>
      {step === 'search' && <FinderSearch spec={spec} finder={finder} onClose={onClose} />}
      {step === 'working' && <Working progress={finder.progress} onCancel={finder.cancel} />}
      {step === 'fit' && draft && (
        <Fit
          spec={spec}
          entry={draft}
          onChange={finder.setDraft}
          onSave={finder.keep}
          onBack={finder.discard}
        />
      )}
    </PieceDialog>
  );
}
