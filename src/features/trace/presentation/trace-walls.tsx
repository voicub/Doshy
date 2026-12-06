'use client';
import { PencilSimpleLineIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import type { Trace } from '@/features/plans/domain/design-types.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Sensitivity } from '@/features/trace/domain/trace-detect.utils';
import ErrorState from '@/core/components/ui/error-state';
import { useVp } from '@/core/hooks/use-vp';
import { Block } from '@/features/site/presentation/site-bits';
import { acceptSuggestions } from '@/features/trace/application/trace-accept.service';
import { useTraceDetect } from '@/features/trace/application/use-trace-detect';
import { useTraceUi } from '@/features/trace/application/trace-ui.store';
import type { Pt } from '@/features/plans/domain/plan.model';
import TraceEdgeSnap from './trace-edge-snap';

const CHOICES: { value: Sensitivity; label: string }[] = [
  { value: 'few', label: 'Few lines' },
  { value: 'normal', label: 'Normal' },
  { value: 'many', label: 'Many lines' },
];

/** "Trace walls": the Wall tool over the picture, with its snapping to the suggestions; and "Look for walls", which suggests straight walls to accept or discard. */
export default function TraceWalls({
  t,
  onClose,
  onLines,
}: {
  t: Trace;
  onClose: () => void;
  onLines?: (lines: { a: Pt; b: Pt }[]) => void;
}) {
  const compact = useVp().vp !== 'regular';
  const { run, start, cancel } = useTraceDetect(t);
  const count = useTraceUi((s) => (s.suggestionsFor === t.resourceId ? s.suggestions.length : 0));
  const sensitivity = useTraceUi((s) => s.sensitivity);
  const setSensitivity = useTraceUi((s) => s.setSensitivity);
  const [added, setAdded] = useState<number | null>(null);
  return (
    <Block title="Trace the walls" name="walls">
      <button
        type="button"
        className="btn sp-wide primary"
        onClick={() => {
          useStore.getState().setTool('wall');
          if (compact) onClose();
        }}
      >
        <PencilSimpleLineIcon size={16} aria-hidden /> Trace walls
      </button>
      <p className="hint">
        Switches to the Wall tool with the picture visible.
        {count ? ' Wall ends snap to the suggestions.' : ''} Lock the picture first so it cannot
        move while you draw.
      </p>
      <TraceEdgeSnap t={t} onLines={onLines} />

      <div className="tr-seg" role="group" aria-label="How many lines to look for">
        {CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={sensitivity === c.value}
            disabled={run.busy}
            onClick={() => setSensitivity(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>
      {run.busy ? (
        <>
          <p className="sp-status" role="status">
            Looking for walls... {Math.round(run.progress * 100)}%
          </p>
          <button type="button" className="btn sp-wide" onClick={cancel}>
            Cancel
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn sp-wide"
          onClick={() => {
            setAdded(null);
            void start();
          }}
        >
          Look for walls
        </button>
      )}
      {run.failed && run.note ? (
        <ErrorState
          title="Could not look for walls"
          text={run.note}
          still="You can still trace the walls by hand."
          onRetry={() => void start()}
        />
      ) : (
        run.note && (
          <p className="field-note" role="status">
            {run.note}
          </p>
        )
      )}
      {added !== null && !count && (
        <p className="field-note ok" role="status">
          {added} {added === 1 ? 'wall' : 'walls'} added. Undo takes them all back at once.
        </p>
      )}

      {count > 0 && (
        <>
          <p className="sp-status" role="status">
            Suggestions: check them
            <small>
              {count} dashed {count === 1 ? 'wall' : 'walls'} on the plan. Tap one to add or remove
              it.
            </small>
          </p>
          <button
            type="button"
            className="btn sp-wide primary"
            onClick={() => setAdded(acceptSuggestions())}
          >
            Accept all ({count})
          </button>
          <button
            type="button"
            className="btn sp-wide"
            onClick={() => useTraceUi.getState().clearSuggestions()}
          >
            Clear suggestions
          </button>
        </>
      )}
      <p className="field-note">
        Only straight horizontal and vertical walls are found, from dark lines on a light page.
        Nothing is added until you accept it.
      </p>
    </Block>
  );
}
