'use client';
import { useModelBudget, type BudgetModel } from '@/features/models/application/use-model-budget';
import { budgetLine } from '@/features/models/domain/model-budget.utils';
import './model-finder.css';

/**
 * What the plan's models cost on this device's quality tier: one line, a thin bar (the fuller of the triangle and the picture budget) and, when it is
 * close or over, plain sentences about what to change. Renders nothing for a plan without models.
 */
export default function ModelBudgetMeter({ lines }: { lines: BudgetModel[] }) {
  const budget = useModelBudget(lines);
  if (!budget) return null;
  const { limits, level } = budget;
  const used = Math.max(
    budget.triangles / limits.triangles,
    budget.textureBytes / limits.textureBytes,
  );
  const pct = Math.round(used * 100);
  const text = budgetLine(budget);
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
      {level !== 'ok' && budget.warnings.length > 0 && (
        <ul>
          {budget.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
