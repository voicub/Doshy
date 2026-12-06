'use client';
import { useMemo } from 'react';
import { CheckCircleIcon } from '@phosphor-icons/react';
import { linkProgress } from '@/features/devices/domain/link-progress.utils';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import './link-progress-chip.css';

/** How many controllable devices are linked to furniture; tapping it jumps to the next unlinked one. Works anywhere (no browser state). */
export default function LinkProgressChip({ onJump }: { onJump: (entityId: string) => void }) {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const { areas, entityArea } = useAreas();
  const p = useMemo(
    () => linkProgress(plan, states, entityArea, areas),
    [plan, states, entityArea, areas],
  );
  if (!p.total) return null;

  if (p.done) {
    return (
      <span className="lp-chip done" role="status">
        <CheckCircleIcon size={16} weight="fill" aria-hidden="true" />
        All {p.total} devices linked
      </span>
    );
  }
  const next = p.next;
  return (
    <button
      type="button"
      className="lp-chip"
      aria-label="Show the next unlinked device"
      title={`${p.unlinked.length} devices are not linked to furniture yet. Tap to show the next one.`}
      onClick={() => next && onJump(next)}
    >
      <span
        className="lp-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuenow={p.linked}
        aria-valuemax={p.total}
        aria-label="Devices linked"
      >
        <span className="lp-fill" style={{ width: `${(p.linked / p.total) * 100}%` }} />
      </span>
      {p.linked} of {p.total}
      <span className="lp-opt"> devices</span> linked
    </button>
  );
}
