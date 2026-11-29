'use client';
import { ArrowsHorizontalIcon, DotsSixVerticalIcon, DotsThreeIcon } from '@phosphor-icons/react';
import { createPortal } from 'react-dom';
import type { KeyboardEvent, PointerEvent } from 'react';
import { cardTitle } from '@/features/mobile/domain/mobile-dashboard.model';
import { keyAction, type KeyAction } from '@/features/mobile/domain/mobile-edit.utils';
import type { EditCard } from '@/features/mobile/application/use-edit-cards';

export type CardHandlers = {
  /** a press on the card or its grip (see useEditDrag) */
  arm: (card: EditCard, e: PointerEvent, grip: boolean) => void;
  /** the resize handle was pressed */
  resize: (card: EditCard, e: PointerEvent) => void;
  menu: (card: EditCard, anchor: HTMLElement) => void;
  key: (card: EditCard, action: KeyAction) => void;
};

/**
 * What edit mode lays over one card of the viewer, drawn into the card's own element: a capture layer that makes the whole card a draggable button (the content
 * under it is inert), the number, a grip, the "..." button and the resize handle. The capture layer is the keyboard way in: arrows move, + and - resize, Enter opens
 * the settings, Delete removes. The buttons are siblings of it, never inside it.
 */
export default function MobileEditCard({
  entry,
  helpId,
  handlers,
  sizeText,
  menuOpen,
}: {
  entry: EditCard;
  helpId: string;
  handlers: CardHandlers;
  sizeText: string;
  menuOpen: boolean;
}) {
  const title = cardTitle(entry.card);
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const action = keyAction(e.key, e.shiftKey);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    handlers.key(entry, action);
  };
  return createPortal(
    <>
      <div
        className="me-layer"
        role="button"
        tabIndex={0}
        data-edit-card={entry.card.id}
        aria-label={`${title}, card ${entry.index + 1} of ${entry.count}, ${sizeText}`}
        aria-describedby={helpId}
        onPointerDown={(e) => handlers.arm(entry, e, false)}
        onKeyDown={onKey}
        onContextMenu={(e) => e.preventDefault()}
      />
      <span className="me-badge" aria-hidden>
        {entry.index + 1}
      </span>
      <button
        type="button"
        className="me-grip me-tap"
        aria-label={`Drag ${title} to move it`}
        tabIndex={-1}
        onPointerDown={(e) => handlers.arm(entry, e, true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <DotsSixVerticalIcon size={18} weight="bold" aria-hidden />
      </button>
      <button
        type="button"
        className="me-more me-tap"
        aria-label={`Options for ${title}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(e) => handlers.menu(entry, e.currentTarget)}
      >
        <DotsThreeIcon size={20} weight="bold" aria-hidden />
      </button>
      <span
        className="me-resize me-tap"
        aria-hidden
        onPointerDown={(e) => handlers.resize(entry, e)}
      >
        <ArrowsHorizontalIcon size={16} weight="bold" />
      </span>
    </>,
    entry.el,
  );
}
