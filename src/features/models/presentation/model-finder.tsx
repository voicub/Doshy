'use client';
import PieceDialog from '@/core/components/ui/piece-dialog';
import EmptyState from '@/core/components/ui/empty-state';
import ErrorState from '@/core/components/ui/error-state';
import Skeleton from '@/core/components/ui/skeleton';
import type { PickedFile } from '@/core/utils/picked-files.utils';
import { useModelFinder } from '@/features/models/application/use-model-finder';
import type { HomeFilterId, PickedModel } from '@/features/models/domain/model-finder.model';
import type { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import ModelFinderCard from './model-finder-card';
import ModelFinderFilters from './model-finder-filters';
import {
  cardBlock,
  creditsInView,
  keyHelpSources,
  sourceNotes,
} from '@/features/models/domain/model-finder-source.utils';
import { hitKey } from '@/features/models/domain/model-finder-query.utils';
import ModelFinderKeyHelp from './model-finder-key-help';
import './model-finder.css';

/** The key panel already says what to do, so a refusal for a missing key or token gets no second error box. */
const isKeyCode = (code: string) => code === 'needs_token' || code === 'needs_key';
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
  /** Files dropped on the app: the finder opens on "From my computer" with them chosen, waiting for the credit and Import. */
  initialFiles?: readonly PickedFile[];
  title?: string;
  /** Called with the downloaded and optimised model. The caller closes the dialog (or keeps it open to pick more). */
  onPicked: (m: PickedModel) => void;
  onClose: () => void;
};

/**
 * Find a furniture or architecture model in the free libraries (Sketchfab, Poly Haven, Poly Pizza, Smithsonian, Khronos samples, NASA, or a link; only ones
 * that may be reused) or take one from this computer, download it, optimise it at the chosen detail and hand it over with its credit. Search and downloads go through this app's own server,
 * which holds the keys.
 */
export default function ModelFinder({
  initialFilter,
  initialQuery,
  initialFiles,
  title = 'Find a 3D model',
  onPicked,
  onClose,
}: Props) {
  const finder = useModelFinder({
    initialFilter,
    initialQuery,
    initialPanel: initialFiles?.length ? 'file' : 'search',
    onPicked,
  });
  const { hits, searching, searched, searchable, error, importError, importing, status } = finder;
  const helpFor = [...keyHelpSources(finder.filters.source, hits, status)];
  if (finder.importKeyFor && !helpFor.includes(finder.importKeyFor))
    helpFor.push(finder.importKeyFor);
  const notes = sourceNotes(finder.reports, status);
  const credits = creditsInView(finder.filters.source, hits);
  const keyError = !!importError && isKeyCode(importError.code);
  return (
    <PieceDialog title={title} onClose={onClose}>
      <div className="pd-scroll mf-body">
        <ModelFinderFilters finder={finder} initialFiles={initialFiles} />
        {importing && <Working progress={finder.progress} onCancel={finder.cancel} />}
        {helpFor.map((id) => (
          <ModelFinderKeyHelp
            key={id}
            source={id}
            checking={searching}
            onCheck={finder.checkAgain}
            open={finder.filters.source !== 'all' || id === finder.importKeyFor}
          />
        ))}
        {importError && !keyError && <Problem title="Could not use that model" err={importError} />}
        {error && !isKeyCode(error.code) && (
          <Problem title="Could not search for models" err={error} onRetry={finder.retry} />
        )}
        {finder.panel === 'search' && (
          <div className="mf-results" aria-busy={searching}>
            {notes.length > 0 && (
              <ul className="mf-notes mf-wide" aria-label="Notes about the libraries">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            {hits.map((h) => (
              <ModelFinderCard
                key={hitKey(h)}
                hit={h}
                detail={finder.detail}
                blocked={importing ? BUSY : cardBlock(h, status)}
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
                text="Try a shorter search, another library, another size, or Any free licence."
              />
            )}
            {!searching && searchable && finder.next && (
              <button type="button" className="btn mf-wide" onClick={finder.showMore}>
                Show more
              </button>
            )}
          </div>
        )}
      </div>
      <footer className="pb-foot mf-foot">
        <span className="field-note">
          {credits.map((c) => (
            <span key={c.id}>
              {c.text}:{' '}
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                {c.linkText}
              </a>
              .{' '}
            </span>
          ))}
          Each model keeps its author and licence; they are saved with it and listed under Credits.
        </span>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </footer>
    </PieceDialog>
  );
}
