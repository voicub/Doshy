'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { formatBytes } from '@/features/models/domain/model-budget.utils';
import { importCost, pictureNote } from '@/features/models/domain/model-finder-cost.utils';
import { sizeLabel, trianglesLabel } from '@/features/models/domain/model-finder-source.utils';
import type { ImportDetail } from '@/features/models/domain/model-finder.model';
import { LICENSE_LABELS } from '@/features/models/domain/model-license.utils';
import { sourceInfo } from '@/features/models/domain/model-source-info.utils';
import type { ModelHit } from '@/features/models/domain/model-source.model';

type Props = {
  hit: ModelHit;
  /** The import detail picked above the results: the cost note says what the model costs at it. */
  detail: ImportDetail;
  /** Why "Use this model" is off right now, or null when it works. */
  blocked: string | null;
  onUse: (hit: ModelHit) => void;
};

/** One search result: picture (or its first letter), library, name, author, licence, size, cost once imported and the button. */
export default function ModelFinderCard({ hit, detail, blocked, onUse }: Props) {
  const cost = importCost(hit, detail);
  const pictures = pictureNote(hit);
  const library = sourceInfo(hit.source).label;
  const facts = [
    trianglesLabel(hit.faces),
    hit.glbBytes === null ? null : formatBytes(hit.glbBytes),
    hit.sizeM ? sizeLabel(hit.sizeM) : null,
    pictures,
  ].filter(Boolean);
  return (
    <article className="mf-card">
      {hit.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny thumbnails (ours, or the library's own for Sketchfab): not worth the image optimiser
        <img
          src={hit.thumb}
          alt={`Picture of ${hit.name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          width={256}
          height={144}
        />
      ) : (
        <div className="mf-thumb" role="img" aria-label={`No picture of ${hit.name}`}>
          {hit.name.trim().charAt(0).toUpperCase() || '?'}
        </div>
      )}
      <h3 title={hit.name}>{hit.name}</h3>
      <p className="mf-by">
        by{' '}
        {hit.authorUrl ? (
          <a href={hit.authorUrl} target="_blank" rel="noopener noreferrer">
            {hit.author}
          </a>
        ) : (
          hit.author || 'an unknown author'
        )}
      </p>
      <p className="mf-badges">
        <span title={`From ${library}`}>{library}</span>
        <span className="mf-lic" title={hit.license.label}>
          {LICENSE_LABELS[hit.license.slug]}
        </span>
        <span className={`mf-cost ${cost.level}`} title={cost.text}>
          {cost.label}
        </span>
        {hit.score !== undefined && (
          <span title="Quality: light, well made and liked, from 0 to 100">
            Quality {Math.round(hit.score)}
          </span>
        )}
      </p>
      <p className="mf-facts">
        {facts.join(', ')}
        <br />
        {cost.text}
        {hit.large && (
          <>
            <br />
            Large model: the optimiser will shrink it.
          </>
        )}
      </p>
      <div className="mf-card-act">
        <button
          type="button"
          className="btn primary"
          disabled={blocked !== null}
          title={blocked ?? undefined}
          onClick={() => onUse(hit)}
        >
          Use this model
        </button>
        <a
          className="btn"
          href={hit.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`View ${hit.name} on ${library}`}
        >
          <ArrowSquareOutIcon size={14} />
          View
        </a>
      </div>
    </article>
  );
}
