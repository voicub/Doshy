'use client';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CheckIcon,
  GearSixIcon,
  PaletteIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import type { SaveStatus } from '@/features/mobile/application/mobile-dashboards.store';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: 'Saved',
  saving: 'Saving...',
  saved: 'Saved',
  conflict: 'Conflict',
  error: 'Not saved',
};

/**
 * The floating bar of the edit mode: undo, redo, the save state, add a card, the look, all settings (the full configurator) and Done. A conflict or a failed save
 * shows the same two ways out as the configurator: take the other version, or try again.
 */
export default function MobileEditToolbar({
  status,
  error,
  canUndo,
  canRedo,
  canAdd,
  canLook,
  onAdd,
  onLook,
  onAll,
  onDone,
}: {
  status: SaveStatus;
  error: string | null;
  canUndo: boolean;
  canRedo: boolean;
  canAdd: boolean;
  canLook: boolean;
  onAdd: () => void;
  onLook: () => void;
  onAll: () => void;
  onDone: () => void;
}) {
  const actions = useMobile.getState().actions;
  return (
    <div className="me-bar-wrap">
      {status === 'conflict' && (
        <div className="me-banner" role="alert">
          <span>
            Someone else changed this dashboard on another device. Your last edits here were not
            saved.
          </span>
          <button
            type="button"
            className="btn primary me-tap"
            onClick={() => actions.reloadAfterConflict()}
          >
            Reload their version
          </button>
        </div>
      )}
      {status === 'error' && error && (
        <div className="me-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn me-tap" onClick={() => void actions.flush()}>
            Try again
          </button>
        </div>
      )}
      <div className="me-bar" role="toolbar" aria-label="Edit this screen">
        <button
          type="button"
          className="icon-btn me-tap"
          aria-label="Undo"
          title="Undo"
          disabled={!canUndo}
          onClick={() => actions.undo()}
        >
          <ArrowCounterClockwiseIcon size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="icon-btn me-tap"
          aria-label="Redo"
          title="Redo"
          disabled={!canRedo}
          onClick={() => actions.redo()}
        >
          <ArrowClockwiseIcon size={18} aria-hidden />
        </button>
        <span className="me-save" data-status={status} role="status" aria-live="polite">
          {SAVE_TEXT[status]}
        </span>
        <button
          type="button"
          className="icon-btn me-tap"
          aria-label="Add a card"
          title="Add a card"
          disabled={!canAdd}
          onClick={onAdd}
        >
          <PlusIcon size={18} aria-hidden />
        </button>
        {canLook && (
          <button
            type="button"
            className="icon-btn me-tap"
            aria-label="Look"
            title="Look"
            onClick={onLook}
          >
            <PaletteIcon size={18} aria-hidden />
          </button>
        )}
        <button
          type="button"
          className="icon-btn me-tap"
          aria-label="All settings"
          title="All settings"
          onClick={onAll}
        >
          <GearSixIcon size={18} aria-hidden />
        </button>
        <button type="button" className="btn primary me-tap me-done" onClick={onDone}>
          <CheckIcon size={16} aria-hidden />
          Done
        </button>
      </div>
    </div>
  );
}
