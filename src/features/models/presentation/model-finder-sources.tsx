'use client';
import { useEffect, useRef } from 'react';
import useRovingToolbar from '@/core/hooks/use-roving-toolbar';
import { chipState, type StatusList } from '@/features/models/domain/model-finder-source.utils';
import { MODEL_SOURCES, sourceInfo } from '@/features/models/domain/model-source-info.utils';
import type { SourceChoice } from '@/features/models/domain/model-source.model';

export type SourceView = SourceChoice | 'url' | 'file';

const CHIPS: readonly { id: SourceView; label: string }[] = [
  { id: 'all', label: 'All' },
  ...MODEL_SOURCES.map((s) => ({ id: s.id, label: s.label })),
];

type Props = {
  value: SourceView;
  status: StatusList;
  onChange: (v: SourceView) => void;
};

/**
 * The library chips: All, each library, From a link. One tab stop with the arrow keys, Home and End moving between them (the row scrolls sideways on a phone
 * and keeps the chosen chip in view). A library that needs a key this server does not have yet shows "Add a key" on its chip; pressing it explains how.
 */
export default function ModelFinderSources({ value, status, onChange }: Props) {
  const row = useRef<HTMLDivElement>(null);
  useRovingToolbar(row);
  useEffect(() => {
    row.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <div className="mf-sources-wrap">
      <div className="mf-chips mf-sources" role="toolbar" aria-label="Library" ref={row}>
        {CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="mf-chip"
            aria-pressed={value === c.id}
            onClick={() => onChange(c.id)}
          >
            {c.label}
            {chipState(c.id, status) === 'needs-key' && (
              <small className="mf-keybadge">Add a key</small>
            )}
          </button>
        ))}
      </div>
      {value !== 'all' && <p className="field-note">{sourceInfo(value).blurb}</p>}
    </div>
  );
}
