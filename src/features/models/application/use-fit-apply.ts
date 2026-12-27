import { useCallback, useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { optimiseSummary } from '@/features/catalog/domain/swap-piece-model.utils';
import type { FitProposal, FitTotals } from '@/features/models/domain/model-fit.utils';
import type { IModelReoptimise } from '@/features/models/domain/model-reoptimise.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/** One model of a run: where it is, the bar of the optimiser, and what it ended with. */
export type FitRow = {
  id: string;
  name: string;
  state: 'wait' | 'working' | 'done' | 'failed';
  fraction: number;
  label: string;
  /** What the optimiser made of it ("31k to 18k triangles, ..."). */
  result?: string;
  /** Why it was left as it was. */
  message?: string;
};

export type FitRun = {
  phase: 'idle' | 'running' | 'done';
  rows: FitRow[];
  before: FitTotals | null;
};

const IDLE: FitRun = { phase: 'idle', rows: [], before: null };
const service = () => getInjection<IModelReoptimise>(MODELS_TYPES.Reoptimise);
const sentence = (e: unknown, fallback: string) =>
  e instanceof Error && e.message ? e.message : fallback;

/**
 * Runs the chosen proposals one model after another (the optimiser holds the page while it works, so two at once would only be slower), keeps a row per
 * model for the dialog's progress lines, and restores one optimised piece to its original. A model that fails keeps its old file and the run goes on.
 */
export function useFitApply() {
  const [run, setRun] = useState<FitRun>(IDLE);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const apply = useCallback(async (proposals: readonly FitProposal[], before: FitTotals) => {
    const patch = (id: string, change: Partial<FitRow>) => {
      if (alive.current)
        setRun((r) => ({ ...r, rows: r.rows.map((x) => (x.id === id ? { ...x, ...change } : x)) }));
    };
    setRun({
      phase: 'running',
      before,
      rows: proposals.map((p) => ({
        id: p.id,
        name: p.name,
        state: 'wait',
        fraction: 0,
        label: 'Waiting',
      })),
    });
    for (const p of proposals) {
      patch(p.id, { state: 'working', label: 'Starting' });
      try {
        const out = await service().apply(p, (fraction, label) => patch(p.id, { fraction, label }));
        patch(p.id, {
          state: 'done',
          fraction: 1,
          label: 'Done',
          result: optimiseSummary(out.before, out.after),
        });
      } catch (e) {
        patch(p.id, {
          state: 'failed',
          message: sentence(e, 'This model could not be optimised. It was left as it was.'),
        });
      }
    }
    if (alive.current) setRun((r) => ({ ...r, phase: 'done' }));
  }, []);

  const restore = useCallback(async (kind: string) => {
    setRestoring(kind);
    setRestoreError(null);
    try {
      await service().restore(kind);
    } catch (e) {
      if (alive.current) setRestoreError(sentence(e, 'The original model could not be restored.'));
    }
    if (alive.current) setRestoring(null);
  }, []);

  return { run, apply, reset: () => setRun(IDLE), restore, restoring, restoreError };
}
