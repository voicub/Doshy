'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PH_SITE } from '@/features/polyhaven/domain/polyhaven.utils';
import {
  filterEntries,
  groupEntries,
  libraryEntries,
  type LibraryEntry,
} from '@/features/models/domain/skin-library.utils';
import { skinLookThumb } from '@/features/plan-editor/application/skin-look-thumb.utils';
import {
  useMatPreview,
  type SkinLibraryState,
} from '@/features/plan-editor/application/use-skin-library';

/** The credit Poly Haven's licence note asks for, shown wherever one of its textures is listed or chosen. */
export function PolyHavenCredit() {
  return (
    <small className="tx-credit">
      Textures from{' '}
      <a href={PH_SITE} target="_blank" rel="noreferrer">
        Poly Haven
      </a>{' '}
      (CC0)
    </small>
  );
}

/** True once the element has been on screen: a Poly Haven file is megabytes, so only the tiles the person scrolls to are read. */
function useSeen() {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    const io = new IntersectionObserver(
      (hits) => hits.some((h) => h.isIntersecting) && setSeen(true),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return { ref, seen };
}

function Thumb({ entry }: { entry: LibraryEntry }) {
  const { ref, seen } = useSeen();
  const preview = useMatPreview(entry.group === 'mat' ? entry.id : null, seen);
  const [broken, setBroken] = useState(false);
  const look = useMemo(() => (entry.group === 'look' ? skinLookThumb(entry.id) : null), [entry]);
  const url = entry.group === 'mat' ? preview?.url : entry.group === 'look' ? look : entry.url;
  return (
    <span ref={ref} aria-hidden>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small preview from our own server or a Blob address: no optimiser, and the browser's lazy loading is what keeps a long list cheap
        <img
          className="tx-thumb"
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
        />
      ) : (
        <i className="tx-thumb" />
      )}
    </span>
  );
}

type Props = {
  library: SkinLibraryState;
  /** The texture the material wears now (`SkinMaterial.tex`), marked in the grid. */
  current?: string;
  onPick: (entry: LibraryEntry) => void;
  onBrowse: () => void;
};

/**
 * "From the library": the owner's stored Poly Haven textures, floor photos and earlier uploads, then the material looks, with a search box. Nothing is read from the
 * server until the section is opened (`library.status`), and a texture file only when its tile is scrolled into view.
 */
export default function SkinLibrary({ library, current, onPick, onBrowse }: Props) {
  const [query, setQuery] = useState('');
  const entries = useMemo(() => libraryEntries(library.resources), [library.resources]);
  const groups = useMemo(() => groupEntries(filterEntries(entries, query)), [entries, query]);
  const hasMat = entries.some((e) => e.group === 'mat');

  return (
    <div className="tx-picker">
      <input
        type="search"
        className="tx-search"
        value={query}
        placeholder="Search textures"
        aria-label="Search the texture library"
        onChange={(e) => setQuery(e.target.value)}
      />
      {library.status === 'loading' && (
        <small className="field-note">Reading your textures...</small>
      )}
      {library.status === 'error' && (
        <p className="tx-error" role="alert">
          Your saved textures could not be read.{' '}
          <button type="button" className="btn" onClick={library.reload}>
            Try again
          </button>
        </p>
      )}
      {groups.map((g) => (
        <div key={g.id} role="group" aria-label={g.label}>
          <p className="tx-group">{g.label}</p>
          <ul className="tx-grid">
            {g.entries.map((e) => (
              <li key={e.ref}>
                <button
                  type="button"
                  className="tx-tile"
                  aria-pressed={e.ref === current}
                  aria-label={`Use ${e.name}`}
                  title={e.name}
                  onClick={() => onPick(e)}
                >
                  <Thumb entry={e} />
                  <span>{e.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {groups.length === 0 && library.status !== 'loading' && (
        <small className="field-note">Nothing matches that search.</small>
      )}
      <button type="button" className="btn" onClick={onBrowse}>
        Find more on Poly Haven...
      </button>
      {(hasMat || current?.startsWith('mat:')) && <PolyHavenCredit />}
    </div>
  );
}
