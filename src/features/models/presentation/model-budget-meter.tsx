'use client';
import { useModelBudget, type BudgetModel } from '@/features/models/application/use-model-budget';
import { budgetLine, formatCount } from '@/features/models/domain/model-budget.utils';
import { drawnSummary, lineText } from '@/features/models/domain/model-drawn.utils';
import { useModelFitUi } from '@/features/models/application/model-fit-ui.store';
import { useFitPlan } from '@/features/models/application/use-fit-plan';
import './model-finder.css';
import './model-fit.css';

/**
 * What the plan's models cost on this device's quality tier: the triangles the scene draws in the current view (level of detail and what is on screen counted), the
 * worst case with every placed copy, a thin bar (the fuller of the two budgets), one line per model with the heaviest marked and, when it is close or over, plain
 * sentences about what to change. Renders nothing for a plan without models.
 */
export default function ModelBudgetMeter({ lines }: { lines: BudgetModel[] }) {
  const view = useModelBudget(lines);
  const fit = useFitPlan(view);
  if (!view) return null;
  const { plan: budget, drawn } = view;
  const { limits, level } = budget;
  const used = Math.max(
    Math.max(drawn.drawn, 0) / limits.triangles,
    budget.triangles / limits.triangles,
    budget.textureBytes / limits.textureBytes,
  );
  const pct = Math.round(used * 100);
  const text = budgetLine(budget);
  const heavy = new Set(drawn.heaviest.map((l) => l.id));
  return (
    <div className={`mbm ${level}`}>
      <p className="mbm-line">{text}</p>
      <div
        className="mbm-bar"
        role="meter"
        aria-label="Model budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, pct)}
        aria-valuetext={`${pct} percent of the budget. ${text}`}
      >
        <i style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {drawn.live && <p className="mbm-drawn">{drawnSummary(drawn)}</p>}
      {level !== 'ok' && budget.warnings.length > 0 && (
        <ul>
          {budget.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {fit && fit.proposals.length > 0 && (
        <button
          type="button"
          className="btn mbm-fit"
          onClick={() => useModelFitUi.getState().show()}
        >
          Fit to budget
        </button>
      )}
      {drawn.lines.length > 1 || drawn.heaviest.length > 0 ? (
        <details className="mbm-models">
          <summary>Per model</summary>
          <ul>
            {drawn.lines.map((l) => (
              <li key={l.id} className={heavy.has(l.id) ? 'mbm-heavy' : undefined}>
                {lineText(l)}
                {heavy.has(l.id)
                  ? `. Optimising it would save ${formatCount(l.saving)} triangles`
                  : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
