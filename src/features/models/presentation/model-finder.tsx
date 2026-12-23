'use client';
import PieceDialog from '@/core/components/ui/piece-dialog';
import EmptyState from '@/core/components/ui/empty-state';
import ErrorState from '@/core/components/ui/error-state';
import Skeleton from '@/core/components/ui/skeleton';
import { useModelFinder } from '@/features/models/application/use-model-finder';
import { SKETCHFAB_CREDIT } from '@/features/models/domain/model-credits.utils';
import type { HomeFilterId, PickedModel } from '@/features/models/domain/model-finder.model';
import type { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import ModelFinderCard from './model-finder-card';
import ModelFinderFilters from './model-finder-filters';
import ModelFinderToken from './model-finder-token';
import './model-finder.css';

const NO_TOKEN = 'Needs a Sketchfab token (see the steps above)';
const BUSY = 'Another model is being prepared';

function Problem({
  title,
  err,
  onRetry,
}: {
  title: string;
  err: ModelFinderError;
  onRetry?: () => void;
}) {
  return (
    <div className="mf-err">
      <ErrorState
        title={title}
        text={err.message}
        still="Your plan and the built-in pieces keep working."
        onRetry={onRetry}
        details={err.detail}
      />
      {err.steps && (
        <ol>
          {err.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** What the import is doing: the step, a bar and Cancel. */
function Working({
  progress,
  onCancel,
}: {
  progress: { f: number; label: string };
  onCancel: () => void;
}) {
  const pct = Math.round(progress.f * 100);
  return (
    <div className="mf-work" role="status">
      <p>{progress.label}...</p>
      <div
        className="mf-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Preparing the model"
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <button type="button" className="btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

type Props = {
  initialFilter?: HomeFilterId;
  initialQuery?: string;
  title?: string;
  /** Called with the downloaded and optimised model. The caller closes the dialog (or keeps it open to pick more). */
  onPicked: (m: PickedModel) => void;
  onClose: () => void;
};

/**
 * Find a furniture or architecture model on Sketchfab (only ones that may be reused: CC0, CC BY, CC BY-SA), download it with the owner's own token,
 * optimise it at the chosen detail and hand it over with its credit. Search and downloads go through this app's own server.
 */
export default function ModelFinder({
  initialFilter,
  initialQuery,
  title = 'Find a 3D model',
  onPicked,
  onClose,
}: Props) {
  const finder = useModelFinder({ initialFilter, initialQuery, onPicked });
  const { hits, searching, searched, searchable, error, importError, canDownload, importing } =
    finder;
  const needsToken = !canDownload || importError?.code === 'needs_token';
  const blocked = importing ? BUSY : canDownload ? null : NO_TOKEN;
  return (
    <PieceDialog title={title} onClose={onClose}>
      <div className="pd-scroll">
        <ModelFinderFilters finder={finder} />
        {importing && <Working progress={finder.progress} onCancel={finder.cancel} />}
        {needsToken && <ModelFinderToken checking={searching} onCheck={finder.retry} />}
        {importError && importError.code !== 'needs_token' && (
          <Problem title="Could not use that model" err={importError} />
        )}
        {error && <Problem title="Could not search Sketchfab" err={error} onRetry={finder.retry} />}
        <div className="mf-results" aria-busy={searching}>
          {hits.map((h) => (
            <ModelFinderCard
              key={h.uid}
              hit={h}
              detail={finder.detail}
              blocked={blocked}
              onUse={(x) => void finder.use(x)}
            />
          ))}
          {searching && (
            <Skeleton
              label="Searching for models"
              lines={hits.length ? 1 : 3}
              className="mf-wide"
            />
          )}
          {!searchable && !searching && (
            <EmptyState
              className="mf-wide"
              title="What are you looking for?"
              text="Pick a kind of model above, or type at least two letters."
            />
          )}
          {searchable && !searching && searched && hits.length === 0 && !error && (
            <EmptyState
              className="mf-wide"
              title="No reusable models found"
              text="Try a shorter search, another size, or Any free licence."
            />
          )}
          {!searching && searchable && finder.next && (
            <button type="button" className="btn mf-wide" onClick={finder.showMore}>
              Show more
            </button>
          )}
        </div>
      </div>
      <footer className="pb-foot mf-foot">
        <span className="field-note">
          {SKETCHFAB_CREDIT}:{' '}
          <a href="https://sketchfab.com" target="_blank" rel="noopener noreferrer">
            sketchfab.com
          </a>
          . Each model keeps its author and licence; they are saved with it and listed under
          Credits.
        </span>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </footer>
    </PieceDialog>
  );
}
