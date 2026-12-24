'use client';
import { useEffect, useId, useRef } from 'react';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { confirmDeleteSelection } from '@/features/plan-editor/application/multi-actions.service';
import { askDelete, useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import './multi-overlay.css';

/** The rectangle being dragged on empty floor with Shift (or Ctrl, Cmd) held. */
function Marquee() {
  const m = useMultiSel((s) => s.marquee);
  if (!m) return null;
  return (
    <div
      className="multi-marquee"
      style={{ left: m.x0, top: m.y0, width: m.x1 - m.x0, height: m.y1 - m.y0 }}
    />
  );
}

function DeleteDialog() {
  const root = useRef<HTMLDialogElement>(null);
  const title = useId();
  const count = useMultiSel((s) => s.ids.length);
  useRestoreFocus();
  useEffect(() => {
    const dialog = root.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (count < 2) askDelete(false); // the selection went away while the question was open
  }, [count]);
  return (
    <dialog
      ref={root}
      className="multi-dialog"
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        askDelete(false);
      }}
    >
      <h2 id={title}>Delete {count} pieces?</h2>
      <p>
        Undo brings them back, all in one step. A rack on the list is removed and its equipment is
        set on the floor in front of it.
      </p>
      <div className="multi-dialog-actions">
        <button type="button" className="btn" autoFocus onClick={() => askDelete(false)}>
          Cancel
        </button>
        <button type="button" className="btn danger" onClick={confirmDeleteSelection}>
          Delete {count} pieces
        </button>
      </div>
    </dialog>
  );
}

/** What the several-pieces selection draws over the 3D view: the rectangle of a Shift drag, and the question before a delete. */
export default function MultiOverlay() {
  const asking = useMultiSel((s) => s.asking);
  return (
    <>
      <Marquee />
      {asking && <DeleteDialog />}
    </>
  );
}
