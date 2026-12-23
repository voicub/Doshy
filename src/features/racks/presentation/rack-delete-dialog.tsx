'use client';
import { useEffect, useId, useRef } from 'react';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useStore } from '@/features/plans/application/plans.store';
import { heldCount, useRackDelete } from '@/features/racks/application/rack-delete.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackEdit, useRackEditable } from '@/features/racks/application/use-rack-edit';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import { deleteRack } from '@/features/racks/domain/rack-ops.utils';
import './rack-delete-dialog.css';

const close = () => useRackDelete.setState({ id: null });

function Dialog({ rackId }: { rackId: string }) {
  const root = useRef<HTMLDialogElement>(null);
  const title = useId();
  const body = useId();
  const rack = useStore((s) => s.plan.items.find((i) => i.id === rackId));
  const held = useStore((s) => heldCount(s.plan, rackId));
  const editable = useRackEditable();
  useRestoreFocus();
  useEffect(() => {
    const dialog = root.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    if (!rack) close(); // undone or deleted elsewhere while the question was open
  }, [rack]);
  if (!rack) return null;
  const answer = (mode: 'unmount' | 'delete') => {
    if (!rackEdit((p) => deleteRack(p, rackId, mode))) return;
    if (useRackUi.getState().open === rackId) useRackUi.getState().closeRack();
    close();
  };
  const name = gearName(rack);
  return (
    <dialog
      ref={root}
      className="rk-dialog"
      aria-labelledby={title}
      aria-describedby={body}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id={title}>Delete {name}?</h2>
      <p id={body}>
        {held === 1 ? 'It holds 1 device.' : `It holds ${held} devices.`} Unmount them to leave them
        on the floor in front of where the rack stood, or delete them with it. Undo brings
        everything back.
      </p>
      {!editable && (
        <p className="rk-dialog-note">
          Editing is off while a past moment is shown or on a read-only page.
        </p>
      )}
      <div className="rk-dialog-actions">
        <button type="button" className="btn" autoFocus onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          disabled={!editable}
          onClick={() => answer('unmount')}
        >
          Unmount all
        </button>
        <button
          type="button"
          className="btn danger"
          disabled={!editable}
          onClick={() => answer('delete')}
        >
          Delete all
        </button>
      </div>
    </dialog>
  );
}

/** Asks what to do with the equipment when a rack that holds some is deleted: Unmount all (it stays on the floor), Delete all, or Cancel. One undo step either way. Mounted lazily by the dashboard while the question is open. */
export default function RackDeleteDialog() {
  const id = useRackDelete((s) => s.id);
  return id ? <Dialog key={id} rackId={id} /> : null;
}
