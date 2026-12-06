'use client';
import { ArrowSquareOutIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useCarModels } from '@/features/cars/application/car-model.store';
import type { CarFinder } from '@/features/cars/application/use-car-finder';
import type { FinderError } from '@/features/cars/domain/car-import.errors';
import { LICENSE_SHORT } from '@/features/cars/domain/car-models.utils';
import type { CarSpec } from '@/features/cars/domain/cars.utils';
import type { SearchHit } from '@/features/models/domain/model-library.model';
import EmptyState from '@/core/components/ui/empty-state';
import ErrorState from '@/core/components/ui/error-state';
import Skeleton from '@/core/components/ui/skeleton';
import { AutoButton, AutoStatus, TokenCard } from './car-auto';

const mb = (n: number) => `${Math.max(1, Math.round(n / 1024 / 1024))} MB`;
const faces = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : String(n)) + ' triangles';

function ErrorNote({ err, onRetry }: { err: FinderError | null; onRetry: () => void }) {
  if (!err) return null;
  return (
    <div className="cmf-err">
      <ErrorState
        title="Could not get a model"
        text={err.message}
        still="The built-in car model keeps working."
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

function Card({
  hit,
  canDownload,
  busy,
  onUse,
}: {
  hit: SearchHit;
  canDownload: boolean;
  busy: boolean;
  onUse: (h: SearchHit) => void;
}) {
  return (
    <article className="cmf-card">
      {/* remote Sketchfab thumbnails, tiny: not worth the image optimiser */}
      <img
        src={hit.thumb}
        alt={`Picture of ${hit.name}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        width={256}
        height={144}
      />
      <h3 title={hit.name}>{hit.name}</h3>
      <p className="cmf-by">
        by{' '}
        <a href={hit.authorUrl} target="_blank" rel="noopener noreferrer">
          {hit.author}
        </a>
      </p>
      <p className="cmf-badges">
        <span className="cmf-lic" title={hit.license.label}>
          {LICENSE_SHORT[hit.license.slug]}
        </span>
        <span>{faces(hit.faces)}</span>
        {hit.glbBytes ? <span>{mb(hit.glbBytes)}</span> : null}
      </p>
      <div className="cmf-card-act">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          title={canDownload ? undefined : 'Needs a Sketchfab token (see the steps above)'}
          onClick={() => onUse(hit)}
        >
          Use this model
        </button>
        <a
          className="btn"
          href={hit.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${hit.name} on Sketchfab`}
        >
          <ArrowSquareOutIcon size={14} />
          View
        </a>
      </div>
    </article>
  );
}

/** Step 1: search real models by name, or paste a Sketchfab link. */
export function FinderSearch({
  spec,
  finder,
  onClose,
}: {
  spec: CarSpec;
  finder: CarFinder;
  onClose: () => void;
}) {
  const current = useCarModels((s) => s.models[spec.id]);
  const { words, err, search: s, fullDetail, setFullDetail, use } = finder;
  return (
    <>
      <div className="pd-scroll">
        <form
          className="cmf-search"
          onSubmit={(e) => {
            e.preventDefault();
            const link = s.q.match(/[a-f0-9]{32}/i); // a pasted Sketchfab link (or model id) goes straight to download
            if (link) void use({ uid: link[0].toLowerCase() });
            else void s.search(s.q.trim());
          }}
        >
          <label className="field cmf-q">
            <span className="label">Search real 3D models, or paste a Sketchfab link</span>
            <input
              enterKeyHint="search"
              value={s.q}
              maxLength={200}
              onChange={(e) => s.setQ(e.target.value)}
              placeholder="Brand model year"
            />
          </label>
          <button
            type="submit"
            className="btn primary"
            disabled={s.searching || s.q.trim().length < 2}
          >
            <MagnifyingGlassIcon size={14} />
            Search
          </button>
        </form>
        <AutoButton carId={spec.id} hasModel={!!current} />
        <AutoStatus carId={spec.id} />
        <div className="cmf-opts">
          {words.alternatives.length > 0 && <span className="label">Also try</span>}
          {words.alternatives.map((a) => (
            <button
              key={a}
              type="button"
              className="pb-chip"
              onClick={() => {
                s.setQ(a);
                void s.search(a);
              }}
            >
              {a}
            </button>
          ))}
          <label className="cmf-check">
            <input
              type="checkbox"
              checked={s.heavy}
              onChange={(e) => s.setHeavy(e.target.checked)}
            />{' '}
            Allow heavy models (over 200 000 triangles, slower to prepare)
          </label>
          <label className="cmf-check">
            <input
              type="checkbox"
              checked={fullDetail}
              onChange={(e) => setFullDetail(e.target.checked)}
            />{' '}
            Keep every detail (no simplifying: sharper, but a big file and a slower scene)
          </label>
        </div>
        {!s.canDownload && <TokenCard onFound={() => s.setCanDownload(true)} />}
        <ErrorNote err={err} onRetry={finder.retry} />
        <div className="cmf-results" aria-busy={s.searching}>
          {s.hits.map((h) => (
            <Card
              key={h.uid}
              hit={h}
              canDownload={s.canDownload}
              busy={s.searching}
              onUse={(x) => void use(x)}
            />
          ))}
          {s.searching && <Skeleton label="Searching for models" lines={3} />}
          {!s.searching && s.searched && s.hits.length === 0 && !err && (
            <EmptyState
              title="No reusable models found"
              text="Try a shorter search, or one of the other names above."
            />
          )}
          {!s.searching && s.next && (
            <button type="button" className="btn" onClick={() => void s.search(s.q.trim(), true)}>
              Show more
            </button>
          )}
        </div>
      </div>
      <footer className="pb-foot cmf-foot">
        <span className="field-note">
          Models are provided by{' '}
          <a href="https://sketchfab.com" target="_blank" rel="noopener noreferrer">
            Sketchfab
          </a>
          . Only models that may be reused are shown (CC0, CC BY, CC BY-SA). The author and licence
          are saved with each one and listed under Credits.
        </span>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </footer>
    </>
  );
}
