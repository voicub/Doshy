'use client';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import type { ModelFinder } from '@/features/models/application/use-model-finder';
import { QUICK_FILTERS } from '@/features/models/domain/home-model-filters.utils';
import { formatCount, IMPORT_PRESETS } from '@/features/models/domain/model-budget.utils';
import {
  chipFilters,
  LICENSE_OPTIONS,
  TRIANGLE_OPTIONS,
} from '@/features/models/domain/model-finder-query.utils';
import type { ImportDetail, LicenseChoice } from '@/features/models/domain/model-finder.model';
import { pbrApplies } from '@/features/models/domain/model-finder-source.utils';
import { pastedRequest } from '@/features/models/application/model-finder-import.utils';
import type { PickedFile } from '@/core/utils/picked-files.utils';
import ModelFinderFile from './model-finder-file';
import ModelFinderLink from './model-finder-link';
import ModelFinderSources, { type SourceView } from './model-finder-sources';

const DETAILS: readonly { id: ImportDetail; label: string; help: string }[] = [
  {
    id: 'tiny',
    label: 'Tiny',
    help: 'Tiny: the smallest pictures and fewest triangles: for small pieces and pieces seen from afar.',
  },
  {
    id: 'light',
    label: 'Light',
    help: 'Light: smaller pictures, fewer triangles: best for a phone or Pi.',
  },
  {
    id: 'standard',
    label: 'Standard',
    help: 'Standard: a good balance for a tablet or a laptop.',
  },
  {
    id: 'high',
    label: 'High',
    help: 'High: sharper pictures and more triangles: best for a fast computer.',
  },
];

const presetNote = (d: ImportDetail) =>
  `Pictures up to ${IMPORT_PRESETS[d].maxTexture} px, up to ${formatCount(IMPORT_PRESETS[d].near)} triangles`;

/** The finder's controls: the library chips, search box (a pasted link downloads at once), quick filter chips, the options and the detail group. Under "From a link" and "From my computer" their form replaces the search. */
export default function ModelFinderFilters({
  finder,
  initialFiles,
}: {
  finder: ModelFinder;
  initialFiles?: readonly PickedFile[];
}) {
  const { filters, setFilters, detail, setDetail, pasted, importing, importPasted, panel } = finder;
  const view: SourceView = panel === 'search' ? filters.source : panel;
  const pickSource = (v: SourceView) => {
    finder.setPanel(v === 'url' || v === 'file' ? v : 'search');
    if (v !== 'url' && v !== 'file') setFilters({ source: v });
  };
  return (
    <>
      <ModelFinderSources value={view} status={finder.status} onChange={pickSource} />
      {panel === 'url' ? (
        <ModelFinderLink finder={finder} />
      ) : panel === 'file' ? (
        <ModelFinderFile finder={finder} initialFiles={initialFiles} />
      ) : (
        <>
          <form
            className="mf-search"
            onSubmit={(e) => {
              e.preventDefault();
              if (pasted) void importPasted();
            }}
          >
            <label className="field mf-q">
              <span className="label">Search 3D models, or paste a link</span>
              <input
                type="search"
                enterKeyHint="search"
                value={filters.q}
                maxLength={200}
                placeholder="For example: oak dining table"
                onChange={(e) => setFilters({ q: e.target.value })}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  if (!pastedRequest(text) || importing) return;
                  e.preventDefault();
                  setFilters({ q: text });
                  void importPasted(text);
                }}
              />
            </label>
            {pasted && (
              <button type="submit" className="btn primary" disabled={importing}>
                <MagnifyingGlassIcon size={14} />
                Use this link
              </button>
            )}
          </form>
          <div className="mf-chips" role="group" aria-label="Kind of model">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="mf-chip"
                aria-pressed={filters.filter === f.id}
                onClick={() => setFilters(chipFilters(filters.filter === f.id ? undefined : f.id))}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="mf-opts">
            <label className="field">
              <span className="label">Licence</span>
              <select
                value={filters.license}
                onChange={(e) => setFilters({ license: e.target.value as LicenseChoice })}
              >
                {LICENSE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">Size</span>
              <select
                value={filters.maxTriangles}
                onChange={(e) => setFilters({ maxTriangles: Number(e.target.value) })}
              >
                {TRIANGLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {pbrApplies(filters.source) && (
              <label className="mf-check">
                <input
                  type="checkbox"
                  checked={filters.pbr}
                  onChange={(e) => setFilters({ pbr: e.target.checked })}
                />
                Standard PBR materials only
              </label>
            )}
          </div>
        </>
      )}
      <div className="mf-detail">
        <span className="label" id="mf-detail-label">
          Detail to keep
        </span>
        <div className="mf-chips" role="group" aria-labelledby="mf-detail-label">
          {DETAILS.map((d) => (
            <button
              key={d.id}
              type="button"
              className="mf-chip"
              aria-pressed={detail === d.id}
              title={presetNote(d.id)}
              onClick={() => setDetail(d.id)}
            >
              {d.label}
            </button>
          ))}
        </div>
        <p className="field-note">{DETAILS.find((d) => d.id === detail)?.help}</p>
      </div>
    </>
  );
}
