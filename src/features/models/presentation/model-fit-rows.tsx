'use client';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';
import type { FitRow } from '@/features/models/application/use-fit-apply';
import { proposalText, type FitProposal } from '@/features/models/domain/model-fit.utils';
import { optimisedText } from '@/features/models/domain/piece-optimise.utils';

/** The proposals, one checkbox each (all on until the owner unticks one). */
export function FitProposals({
  proposals,
  off,
  onToggle,
}: {
  proposals: readonly FitProposal[];
  off: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="mfit-list" aria-label="Models to optimise">
      {proposals.map((p) => (
        <li key={p.id}>
          <label className="mf-check">
            <input type="checkbox" checked={!off.has(p.id)} onChange={() => onToggle(p.id)} />
            <span>{proposalText(p)}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** A progress line per model while the optimiser works, and what became of each one after. */
export function FitProgress({ rows }: { rows: readonly FitRow[] }) {
  return (
    <ul className="mfit-list" aria-label="Progress">
      {rows.map((r) => (
        <li key={r.id} className="mf-work" role="status">
          <p>
            {r.state === 'failed'
              ? `${r.name}: left as it was. ${r.message}`
              : r.state === 'done'
                ? `${r.name}: ${r.result}`
                : `${r.name}: ${r.label}${r.state === 'working' ? '...' : ''}`}
          </p>
          {r.state === 'working' && (
            <div
              className="mf-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(r.fraction * 100)}
              aria-label={`Optimising ${r.name}`}
            >
              <i style={{ width: `${Math.round(r.fraction * 100)}%` }} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The optimised pieces of the plan, each with its way back. */
export function FitRestoreList({
  pieces,
  restoring,
  onRestore,
}: {
  pieces: readonly CustomPiece[];
  restoring: string | null;
  onRestore: (kind: string) => void;
}) {
  if (!pieces.length) return null;
  return (
    <section className="mfit-restore" aria-label="Optimised models">
      <span className="label">Already optimised</span>
      <ul className="mfit-list">
        {pieces.map((p) =>
          p.optimise ? (
            <li key={p.kind} className="mfit-restore-row">
              <span>{`${p.name}: ${optimisedText(p.optimise)}`}</span>
              <button
                type="button"
                className="btn"
                disabled={restoring !== null}
                aria-label={`Restore the original model of ${p.name}`}
                onClick={() => onRestore(p.kind)}
              >
                {restoring === p.kind ? 'Restoring...' : 'Restore original'}
              </button>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
