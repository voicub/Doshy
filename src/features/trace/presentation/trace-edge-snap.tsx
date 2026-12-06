'use client';
import type { Trace } from '@/features/plans/domain/design-types.model';
import type { Pt } from '@/features/plans/domain/plan.model';
import { imageToPlan } from '@/features/trace/domain/trace-geom.utils';
import { Switch } from '@/features/site/presentation/site-bits';
import { useTraceEdges } from '@/features/trace/application/use-trace-edges';
import { useTraceUi } from '@/features/trace/application/trace-ui.store';

/** "Snap walls to the lines in the picture": looks for straight lines in the picture the first time it is switched on, then keeps wall ends locking onto them. */
export default function TraceEdgeSnap({
  t,
  onLines,
}: {
  t: Trace;
  onLines?: (lines: { a: Pt; b: Pt }[]) => void;
}) {
  const { run, start, cancel } = useTraceEdges(t);
  const snap = useTraceUi((s) => s.edgeSnap);
  // null: the picture has not been looked at yet. Until then the switch shows off, whatever `edgeSnap` remembers.
  const found = useTraceUi((s) => (s.edgesFor === t.resourceId ? s.edges.length : null));
  const on = snap && (run.busy || found !== null);
  const change = (next: boolean) => {
    useTraceUi.getState().setEdgeSnap(next);
    if (!next) cancel();
    else if (found === null) void start();
  };
  return (
    <>
      <Switch on={on} onChange={change} label="Snap walls to the lines in the picture" />
      <p className="hint">
        Wall ends lock onto the straight lines and corners found in the picture, at any angle. Hold
        Alt to place a wall end freely.
      </p>
      {run.busy && (
        <>
          <p className="sp-status" role="status">
            Looking for lines... {Math.round(run.progress * 100)}%
          </p>
          <button type="button" className="btn sp-wide" onClick={cancel}>
            Cancel
          </button>
        </>
      )}
      {run.note && (
        <>
          <p className="field-note warn" role="alert">
            {run.note}
          </p>
          <button type="button" className="btn sp-wide" onClick={() => void start()}>
            Try again
          </button>
        </>
      )}
      {on && found !== null && found > 0 && onLines && (
        <button
          type="button"
          className="btn sp-wide"
          onClick={() => {
            const { edges } = useTraceUi.getState();
            onLines(
              edges.map((l) => ({
                a: imageToPlan(t, { x: l.x1, y: l.y1 }),
                b: imageToPlan(t, { x: l.x2, y: l.y2 }),
              })),
            );
          }}
        >
          Snap my walls to these lines...
        </button>
      )}
      {on && found !== null && (
        <p className="field-note" role="status">
          {found
            ? `${found} straight ${found === 1 ? 'line' : 'lines'} found in the picture.`
            : 'No clear lines found. A sharper, higher-contrast picture works better.'}
        </p>
      )}
    </>
  );
}
