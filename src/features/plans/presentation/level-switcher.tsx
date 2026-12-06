'use client';
import { useRef } from 'react';
import useRovingToolbar from '@/core/hooks/use-roving-toolbar';
import { useStore } from '@/features/plans/application/plans.store';
import { findLevel, sortedLevels } from '@/features/plans/domain/levels.utils';
import './level-switcher.css';

const m = (n: number) => `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(2)} M`;

/** Level chips under the brand, lowest storey first. One level: a quiet tag with its name and elevation. */
export default function LevelSwitcher() {
  const plan = useStore((s) => s.plan);
  const active = useStore((s) => s.activeLevel);
  const current = findLevel(plan, active);
  if (sortedLevels(plan).length < 2) {
    return (
      <div
        className="levels single"
        role="status"
        aria-label={`${current.name}, elevation ${current.elevation.toFixed(2)} metres`}
      >{`${current.name} ${m(current.elevation)}`}</div>
    );
  }
  return <LevelChips />;
}

/** One tab stop for all the chips (arrow keys move between them): a tall building would cost a keyboard user a Tab press per storey before the mode bar. */
function LevelChips() {
  const plan = useStore((s) => s.plan);
  const active = useStore((s) => s.activeLevel);
  const setActive = useStore((s) => s.setActiveLevel);
  const row = useRef<HTMLDivElement>(null);
  useRovingToolbar(row);
  const levels = sortedLevels(plan);
  const current = findLevel(plan, active);
  return (
    <div className="levels" role="toolbar" aria-label="Level" ref={row}>
      {levels.map((l) => (
        <button
          key={l.id}
          type="button"
          className={`level-chip ${l.id === current.id ? 'active brackets' : ''}`}
          aria-pressed={l.id === current.id}
          onClick={() => setActive(l.id)}
          title="PageUp / PageDown change level"
        >
          <span>{l.name}</span>
          <small>{m(l.elevation)}</small>
        </button>
      ))}
    </div>
  );
}
