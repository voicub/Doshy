'use client';
import { useState } from 'react';
import type { ModelFinder } from '@/features/models/application/use-model-finder';
import {
  EMPTY_LINK_CREDIT,
  isLibraryPage,
  linkProblem,
} from '@/features/models/domain/model-finder-link.utils';
import type { LicenseSlug } from '@/features/models/domain/model-library.model';
import type { LinkCredit } from '@/features/models/domain/model-source.model';

export const LICENCES: readonly { id: LicenseSlug; label: string }[] = [
  { id: 'cc0', label: 'CC0' },
  { id: 'by', label: 'CC BY' },
  { id: 'by-sa', label: 'CC BY-SA' },
  { id: 'pd', label: 'Public domain' },
  { id: 'other', label: 'Other' },
];

/** "From a link": a direct .glb, .gltf or .zip link with the credit the owner types, or a page of Poly Haven, Poly Pizza or Smithsonian (those carry their own credit). */
export default function ModelFinderLink({ finder }: { finder: ModelFinder }) {
  const [url, setUrl] = useState('');
  const [credit, setCredit] = useState<LinkCredit>(EMPTY_LINK_CREDIT);
  const set = (patch: Partial<LinkCredit>) => setCredit((c) => ({ ...c, ...patch }));
  const problem = linkProblem(url, credit);
  const page = isLibraryPage(url);
  const optional = page ? ' (optional)' : '';
  return (
    <form
      className="mf-link"
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem && !finder.importing) void finder.importLink(url, credit);
      }}
    >
      <label className="field">
        <span className="label">Link to the model</span>
        <input
          type="url"
          value={url}
          maxLength={2000}
          placeholder="https://example.com/chair.glb"
          onChange={(e) => setUrl(e.target.value)}
        />
        <span className="field-note">
          A direct .glb, .gltf or .zip link, or a page of Poly Haven, Poly Pizza or Smithsonian.
        </span>
      </label>
      <div className="mf-opts">
        <label className="field">
          <span className="label">{`Model name${optional}`}</span>
          <input
            value={credit.name}
            maxLength={80}
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">{`Author${optional}`}</span>
          <input
            value={credit.author}
            maxLength={80}
            onChange={(e) => set({ author: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">Author link (optional)</span>
          <input
            type="url"
            value={credit.authorUrl}
            placeholder="https://"
            onChange={(e) => set({ authorUrl: e.target.value })}
          />
        </label>
        <label className="field">
          <span className="label">{`Licence${optional}`}</span>
          <select
            value={credit.license}
            onChange={(e) => set({ license: e.target.value as LicenseSlug })}
          >
            {LICENCES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {credit.license === 'other' && !page && (
          <label className="field">
            <span className="label">Licence in a few words (required)</span>
            <input
              value={credit.licenseLabel}
              maxLength={60}
              required
              onChange={(e) => set({ licenseLabel: e.target.value })}
            />
          </label>
        )}
      </div>
      <label className="mf-check">
        <input
          type="checkbox"
          checked={credit.confirmed}
          onChange={(e) => set({ confirmed: e.target.checked })}
        />
        I may use this file
      </label>
      {problem && url.trim() && <p className="field-note warn">{problem}</p>}
      <button type="submit" className="btn primary" disabled={problem !== null || finder.importing}>
        Import
      </button>
    </form>
  );
}
