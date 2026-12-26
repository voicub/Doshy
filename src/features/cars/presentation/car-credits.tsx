'use client';
import EmptyState from '@/core/components/ui/empty-state';
import { useMemo, useState } from 'react';
import { useCarModels } from '@/features/cars/application/car-model.store';
import { creditsOf, LICENSE_SHORT } from '@/features/cars/domain/car-models.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import { PH_CREDIT } from '@/features/polyhaven/domain/polyhaven.utils';
import {
  creditsOf as phCredits,
  sourceLink,
} from '@/features/polyhaven/domain/polyhaven-piece.utils';
import { modelCreditsOf } from '@/features/catalog/domain/piece-credits.utils';
import { MODEL_SOURCES } from '@/features/models/domain/model-source-info.utils';
import PieceDialog from '@/core/components/ui/piece-dialog';
import './car-model-finder.css';

/**
 * Who made the real 3D car models this app shows, under which licence, and where they come from. The Creative Commons licences require this
 * to stay visible wherever the model is used; the app never bundles the models, each user downloads their own from Sketchfab.
 */
export default function CarCredits({ onClose }: { onClose: () => void }) {
  const models = useCarModels((s) => s.models);
  const list = useMemo(() => creditsOf(models), [models]);
  const pieces = useCustom((s) => s.pieces);
  const ph = useMemo(() => phCredits(pieces), [pieces]);
  const credits = useMemo(() => modelCreditsOf(pieces), [pieces]);
  const libraries = MODEL_SOURCES.filter((s) => credits.some((c) => c.source === s.id));
  // the car note and its empty state only when cars are in use, or when there is nothing else to credit
  const showCars = list.length > 0 || (ph.length === 0 && credits.length === 0);
  return (
    <PieceDialog title="Credits for 3D models" onClose={onClose}>
      <div className="pd-scroll">
        {showCars && (
          <>
            <p className="cmc-note">
              Real car models come from{' '}
              <a href="https://sketchfab.com" target="_blank" rel="noopener noreferrer">
                Sketchfab
              </a>
              . They are not part of this app: each one was downloaded with your own Sketchfab
              account, under a Creative Commons licence that allows reuse (CC0, CC BY or CC BY-SA),
              and is kept only on your device. The author must be credited, so keep this list with
              any picture or plan you share.
            </p>
            {list.length === 0 ? (
              <EmptyState
                title="No real car models in use"
                text={`Open a car, then press "Make this car look exact".`}
              />
            ) : (
              <ul className="cmc-list">
                {list.map(({ attribution: a, carIds }) => (
                  <li key={a.uid}>
                    <strong>{a.name}</strong>
                    <span>
                      by{' '}
                      {a.authorUrl ? (
                        <a href={a.authorUrl} target="_blank" rel="noopener noreferrer">
                          {a.author}
                        </a>
                      ) : (
                        a.author
                      )}
                      {' · '}
                      <a href={a.licenseUrl || undefined} target="_blank" rel="noopener noreferrer">
                        {LICENSE_SHORT[a.license]}
                      </a>
                      {' · '}
                      <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer">
                        Source on Sketchfab
                      </a>
                    </span>
                    <span>Used for: {carIds.map((id) => CATALOG[id]?.label ?? id).join(', ')}</span>
                    <span>{a.line}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {ph.length > 0 && (
          <>
            <h3 className="label">Poly Haven models (CC0)</h3>
            <p className="cmc-note">
              {PH_CREDIT}. These models are free to use without credit; the authors are named here
              to thank them.
            </p>
            <ul className="cmc-list">
              {ph.map((s) => (
                <li key={s.id}>
                  <strong>{s.name}</strong>
                  <span>
                    {s.authors ? `by ${s.authors} · ` : ''}
                    <a href={sourceLink(s.id)} target="_blank" rel="noopener noreferrer">
                      Source on Poly Haven
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        {libraries.map((s) => (
          <section key={s.id}>
            <h3 className="label">
              {s.id === 'file' ? 'Models from my computer' : `${s.label} models`}
            </h3>
            {s.credit && (
              <p className="cmc-note">
                {s.credit.text}. Keep this list with any picture or plan you share.
              </p>
            )}
            <ul className="cmc-list">
              {credits
                .filter((c) => c.source === s.id)
                .map((c) => (
                  <li key={c.uid}>
                    <strong>{c.name}</strong>
                    <span>
                      by{' '}
                      {c.authorUrl ? (
                        <a href={c.authorUrl} target="_blank" rel="noopener noreferrer">
                          {c.author}
                        </a>
                      ) : (
                        c.author
                      )}
                      {' · '}
                      {c.licenseUrl ? (
                        <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer">
                          {c.licenseLabel}
                        </a>
                      ) : (
                        c.licenseLabel
                      )}
                      {c.sourceUrl && (
                        <>
                          {' · '}
                          <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">
                            {s.id === 'url' || s.id === 'file' ? 'Source' : `Source on ${s.label}`}
                          </a>
                        </>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <footer className="pb-foot">
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </footer>
    </PieceDialog>
  );
}

/** "3D model credits" link for the catalog drawer; shown while a real car model or a Poly Haven piece is in use. */
export function CreditsLink() {
  const count = useCarModels((s) => Object.keys(s.models).length);
  const hasPh = useCustom((s) => s.pieces.some((p) => p.source));
  const [open, setOpen] = useState(false);
  if (!count && !hasPh) return null;
  return (
    <>
      <button type="button" className="cmf-credits-link" onClick={() => setOpen(true)}>
        3D model credits
      </button>
      {open && <CarCredits onClose={() => setOpen(false)} />}
    </>
  );
}
