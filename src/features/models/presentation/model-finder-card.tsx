'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { formatCount } from '@/features/models/domain/model-budget.utils';
import { importCost, pictureNote } from '@/features/models/domain/model-finder-cost.utils';
import type { ImportDetail } from '@/features/models/domain/model-finder.model';
import type { SearchHit } from '@/features/models/domain/model-library.model';
import { LICENSE_LABELS } from '@/features/models/domain/model-license.utils';

type Props = {
  hit: SearchHit;
  /** The import detail picked above the results: the cost note says what the model costs at it. */
  detail: ImportDetail;
  /** Why "Use this model" is off right now, or null when it works. */
  blocked: string | null;
  onUse: (hit: SearchHit) => void;
};

/** One search result: picture, name, author, licence, size, cost once imported and the button. */
export default function ModelFinderCard({ hit, detail, blocked, onUse }: Props) {
  const cost = importCost(hit, detail);
  const pictures = pictureNote(hit);
  return (
    <article className="mf-card">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote Sketchfab thumbnails, tiny: not worth the image optimiser */}
      <img
        src={hit.thumb}
        alt={`Picture of ${hit.name}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        width={256}
        height={144}
      />
      <h3 title={hit.name}>{hit.name}</h3>
      <p className="mf-by">
        by{' '}
        <a href={hit.authorUrl} target="_blank" rel="noopener noreferrer">
          {hit.author}
        </a>
      </p>
      <p className="mf-badges">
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
        {formatCount(hit.faces)} triangles
        {pictures ? `, ${pictures}` : ''}
        <br />
        {cost.text}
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
          aria-label={`View ${hit.name} on Sketchfab`}
        >
          <ArrowSquareOutIcon size={14} />
          View
        </a>
      </div>
    </article>
  );
}
