'use client';
import Eyebrow from '@/core/components/ui/eyebrow';
import Numeral from '@/core/components/ui/numeral';
import type { Preview } from '@/features/racks/domain/rack-import-preview.utils';

type Props = {
  preview: Preview;
  rackName: string;
  editable: boolean;
  onApply: () => void;
  /** Offered when the ticked devices do not fit but would as half width kinds. */
  fit?: { names: string[]; left: number; onFit: () => void };
};

/** Where each ticked device would land (`U40 to U41  Server (2U)`) and what does not fit, before anything is added. One button adds them all as one undo step. */
export default function RackImportPreview({ preview, rackName, editable, onApply, fit }: Props) {
  const n = preview.lines.length;
  return (
    <section className="rki-preview" aria-label="Preview">
      <Eyebrow as="h4">Preview in {rackName}</Eyebrow>
      {n > 0 ? (
        <ol className="rki-lines">
          {preview.lines.map((l) => (
            <li key={l.key}>
              <span className="rki-range">
                {l.range}
                {l.width === 'half' && (l.slot === 1 ? ', right' : ', left')}
              </span>
              <span className="rki-line-name">{l.name}</span>
              <span className="rki-line-size">
                <Numeral value={l.size} unit="U" size="sm" />
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="hint">Nothing is ticked, so nothing will be added.</p>
      )}
      {preview.skipped.length > 0 && (
        <ul className="rki-skipped" aria-label="Will not be added">
          {preview.skipped.map((s) => (
            <li key={s.key}>
              <b>{s.name}</b> {s.why}
            </li>
          ))}
        </ul>
      )}
      {preview.hint && <p className="field-note">{preview.hint}</p>}
      {fit && (
        <div className="rki-fit">
          <p className="field-note">
            Mounted as half width pieces, {fit.names.join(', ')} share rows (
            {fit.left === 0 ? 'everything fits' : `${fit.left} still left out`}). A mini PC and a
            small coordinator on one shelf are a half width row each, side by side.
          </p>
          <button type="button" className="btn" disabled={!editable} onClick={fit.onFit}>
            Mount them half width
          </button>
        </div>
      )}
      <button
        type="button"
        className="btn primary"
        disabled={!editable || n === 0}
        onClick={onApply}
      >
        Add {n} {n === 1 ? 'device' : 'devices'} to the rack
      </button>
      {!editable && (
        <p className="hint">Adding is off while a past moment is shown or on a read-only page.</p>
      )}
      <p className="field-note">
        Nothing in the rack moves and nothing is written to Home Assistant. One undo step takes it
        all back.
      </p>
    </section>
  );
}
