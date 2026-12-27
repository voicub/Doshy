'use client';
import { useState } from 'react';
import PieceDialog from '@/core/components/ui/piece-dialog';
import EmptyState from '@/core/components/ui/empty-state';
import { useQuality } from '@/core/lib/quality.store';
import { useFitApply } from '@/features/models/application/use-fit-apply';
import { useHomeFit } from '@/features/models/application/use-fit-plan';
import { TIER_MODEL_BUDGET, formatCount } from '@/features/models/domain/model-budget.utils';
import { fitAfter, fitHeader, fitSummary } from '@/features/models/domain/model-fit.utils';
import { FitProgress, FitProposals, FitRestoreList } from './model-fit-rows';
import './model-finder.css';
import './model-fit.css';

/**
 * Fit to budget / Optimise my home: the heaviest models of the active plan with what a lighter copy of each would save, one checkbox per model, Apply with a progress
 * line per model, and Restore original for every optimised piece. Builds its own lines from the plan, so it works with the My pieces drawer closed.
 */
export default function ModelFitDialog({ onClose }: { onClose: () => void }) {
  const tier = useQuality((s) => s.tier);
  const { fit, settled, optimised, hasModels } = useHomeFit();
  const { run, apply, reset, restore, restoring, restoreError } = useFitApply();
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const busy = run.phase === 'running';
  const chosen = fit?.proposals.filter((p) => !off.has(p.id)) ?? [];
  const after = fit ? fitAfter(fit.before, chosen) : null;
  const limit = TIER_MODEL_BUDGET[tier].triangles;
  const toggle = (id: string) =>
    setOff((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <PieceDialog title="Optimise my home" onClose={() => !busy && onClose()}>
      <div className="pd-scroll mf-body">
        {run.phase === 'idle' && (
          <>
            {!hasModels && (
              <EmptyState
                title="No imported 3D models in this plan"
                text="Models you import from the finder or from your computer and place in the plan can be made lighter here."
              />
            )}
            {hasModels && (!fit || !settled) && <p role="status">Measuring your models...</p>}
            {fit && settled && after && (
              <>
                <p className="mfit-head" role="status">
                  {fitHeader(fit.before, after, tier)}
                </p>
                {fit.proposals.length === 0 && (
                  <p className="field-note">
                    Nothing to lighten: every model here is already light, small, or not stored on
                    this device.
                  </p>
                )}
                {fit.over && after.placed > limit && fit.proposals.length > 0 && (
                  <p className="field-note warn" role="status">
                    {`Even with all of these changes the plan stays over this quality level's budget (${formatCount(after.placed)} placed of ${formatCount(limit)}). Place fewer copies, pick lighter models, or choose a higher quality level.`}
                  </p>
                )}
                <FitProposals proposals={fit.proposals} off={off} onToggle={toggle} />
              </>
            )}
            <FitRestoreList
              pieces={optimised}
              restoring={restoring}
              onRestore={(k) => void restore(k)}
            />
            {restoreError && (
              <p className="field-note warn" role="alert">
                {restoreError}
              </p>
            )}
          </>
        )}
        {run.phase !== 'idle' && <FitProgress rows={run.rows} />}
        {run.phase === 'done' && run.before && (
          <p className="mfit-head" role="status">
            {fit && settled
              ? `${fitSummary(run.before, fit.before)}. ${fit.over ? 'Your models are still over the budget for this quality level.' : 'Your models now fit the budget.'}`
              : 'Measuring the result...'}
          </p>
        )}
      </div>
      <footer className="pb-foot mf-foot">
        <span className="field-note">
          Your original model files are kept. Restore original puts a model back at any time.
        </span>
        {run.phase === 'done' && fit && fit.proposals.length > 0 && (
          <button type="button" className="btn" onClick={reset}>
            Optimise more
          </button>
        )}
        <button type="button" className="btn" disabled={busy} onClick={onClose}>
          Close
        </button>
        {run.phase === 'idle' && (
          <button
            type="button"
            className="btn primary"
            disabled={!chosen.length || !settled}
            onClick={() => fit && void apply(chosen, fit.before)}
          >
            {`Apply${chosen.length ? ` (${chosen.length})` : ''}`}
          </button>
        )}
      </footer>
    </PieceDialog>
  );
}
