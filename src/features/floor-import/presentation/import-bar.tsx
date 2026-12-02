'use client';
import { XIcon } from '@phosphor-icons/react';
import { useVp } from '@/core/hooks/use-vp';
import '@/features/site/presentation/site-panel.css';
import '@/core/components/ui/compact-panels.css';
import {
  MATCH_STEPS,
  useFloorImport,
} from '@/features/floor-import/application/floor-import.store';

/** Compact screens only: while the clicks of "line it up" or "set north" are placed the panel steps aside and this one-row bar says what to click and how to cancel. */
export default function ImportBar() {
  const compact = useVp().vp !== 'regular';
  const match = useFloorImport((s) => s.matchPts);
  const north = useFloorImport((s) => s.northPts);
  const hint = match
    ? `Click ${MATCH_STEPS[match.length]} (${match.length + 1} of 4).`
    : north && north.length < 2
      ? north.length === 0
        ? 'Click the start of a line whose compass direction you know.'
        : 'Now click the other end of it.'
      : null;
  if (!compact || !hint) return null;
  const stop = () => {
    const s = useFloorImport.getState();
    s.matchStop();
    s.northStop();
  };
  return (
    <div className="sp-alignbar sp-touchbar hud" role="group" aria-label="Floor plan import">
      <p className="sp-ab-hint" role="status">
        {hint}
      </p>
      <div className="sp-ab-row">
        <button type="button" className="btn sp-ab-btn sp-ab-text" onClick={stop}>
          <XIcon size={20} aria-hidden /> Cancel
        </button>
      </div>
    </div>
  );
}
