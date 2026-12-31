'use client';
import { PlusIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import { cardTitle } from '@/features/mobile/domain/mobile-dashboard.model';
import { widthsOf } from '@/features/mobile/domain/mobile-edit.utils';
import { canAddCard } from '@/features/mobile/domain/mobile-tabs.utils';
import {
  retainMobileDashboards,
  useMobile,
} from '@/features/mobile/application/mobile-dashboards.store';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';
import { useEditActions, widthOf } from '@/features/mobile/application/use-edit-actions';
import { useEditCards, type EditCard } from '@/features/mobile/application/use-edit-cards';
import { useEditDrag } from '@/features/mobile/application/use-edit-drag';
import { beginResize } from '@/features/mobile/application/use-edit-resize';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import MobileEditCard, { type CardHandlers } from './mobile-edit-card';
import MobileEditMenu, { type MenuAction } from './mobile-edit-menu';
import MobileEditSheets, { type EditSheet } from './mobile-edit-sheets';
import MobileEditToolbar from './mobile-edit-toolbar';
import { useMotionLevel } from './motion.context';
import './mobile-edit.css';

const TOAST_MS = 6000;
const HELP =
  'Arrow keys move this card, plus and minus change its width, Enter opens its settings, Delete removes it.';

/** Cards of the page that edit mode makes inert (no keyboard or pointer reaches a toggle, a slider or a link in a card). Returns how to undo it. */
function freezeCards(cards: readonly EditCard[]): () => void {
  const frozen: Element[] = [];
  for (const { el } of cards)
    for (const child of el.children)
      if (!child.className.toString().startsWith('me-') && !child.hasAttribute('inert')) {
        child.setAttribute('inert', '');
        frozen.push(child);
      }
  return () => frozen.forEach((el) => el.removeAttribute('inert'));
}

/**
 * In-place edit mode of the viewer `/m/<id>`: the live grid becomes an editable canvas. The viewer draws the store's draft while this is open; this component lays
 * controls over each card (portals into the card elements), and every change is an `edit` on the same store the configurator uses, so saving, undo and conflicts are
 * the same. Drag, resize and keys: use-edit-drag.ts, use-edit-resize.ts, use-edit-actions.ts.
 */
export default function MobileEditMode({ id, onClose }: { id: number; onClose: () => void }) {
  const d = useMobile((s) => s.current);
  const status = useMobile((s) => s.status);
  const error = useMobile((s) => s.error);
  const canUndo = useMobile((s) => s.canUndo);
  const canRedo = useMobile((s) => s.canRedo);
  const list = useMobile((s) => s.list);
  const level = useMotionLevel(d?.motion);
  const scan = useEditCards(d?.id === id ? d : null);
  const helpId = useId();
  const [sheet, setSheet] = useState<EditSheet | null>(null);
  const [menu, setMenu] = useState<{ id: string; rect: DOMRect; from: HTMLElement } | null>(null);
  const [said, setSaid] = useState('');
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const focusId = useRef<string | null>(null);
  const stuck = useRef(false);
  const stopResize = useRef<(() => void) | null>(null);

  const actions = useEditActions({
    say: setSaid,
    focus: (cardId) => (focusId.current = cardId),
    removed: (title) => setToast((t) => ({ text: `Deleted ${title}`, n: (t?.n ?? 0) + 1 })),
  });
  const openSettings = useCallback((c: EditCard) => setSheet({ v: 'settings', id: c.card.id }), []);
  const drag = useEditDrag(level, (c, _from, to) => actions.move(c.card.id, to), openSettings);

  useEffect(() => retainMobileDashboards(), []);
  useEffect(() => {
    const { current, actions: store } = useMobile.getState();
    let live = true; // the answer of an earlier effect (React StrictMode, a quick id change) must not decide `failed`
    if (current?.id !== id) void store.open(id).then((ok) => live && setFailed(!ok));
    const app = document.querySelector('.mv-app');
    app?.setAttribute('data-editing', '1');
    return () => {
      live = false;
      app?.removeAttribute('data-editing');
      stopResize.current?.();
      void useMobile.getState().actions.flush(true); // what is pending is sent; the draft stays in the store for the viewer behind
    };
  }, [id]);

  useEffect(() => freezeCards(scan.cards), [scan.cards]);

  // after React drew a change: the dragged card lands, and the keyboard focus follows the card that moved
  useLayoutEffect(() => {
    drag.settle();
    const want = focusId.current;
    if (!want) return;
    const layer = document.querySelector<HTMLElement>(`[data-edit-card="${CSS.escape(want)}"]`);
    if (layer) {
      focusId.current = null;
      layer.focus();
    }
  }, [d, scan, drag]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const done = useCallback(async () => {
    await useMobile.getState().actions.flush();
    const { status: now } = useMobile.getState();
    if ((now === 'conflict' || now === 'error') && !stuck.current) {
      stuck.current = true; // the first Done keeps the screen so the problem can be read, the second leaves
      return;
    }
    onClose();
  }, [onClose]);

  const closeMenu = useCallback(() => {
    menu?.from.focus({ preventScroll: true });
    setMenu(null);
  }, [menu]);

  const showAll = useCallback(() => useMobileConfigUi.getState().show({ do: 'edit', id }), [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (isTypingTarget(e.target)) return void (e.target as HTMLElement).blur();
        if (sheet) setSheet(null);
        else if (menu) closeMenu();
        else void done();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isTypingTarget(e.target)) {
        e.preventDefault();
        const store = useMobile.getState().actions;
        if (e.shiftKey) store.redo();
        else store.undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, menu, done, closeMenu]);

  const handlers: CardHandlers = {
    arm: (c, e, grip) => drag.arm(c, e, grip),
    resize: (c, e) => {
      e.preventDefault();
      e.stopPropagation();
      const columns = useMobile.getState().current?.columns ?? 1;
      const widths = widthsOf(MOBILE_CARDS[c.card.kind].sizes, columns);
      stopResize.current?.();
      stopResize.current = beginResize(
        c,
        widths,
        widthOf(c.card, columns),
        (w) => actions.resize(c.card.id, w, true),
        () => {
          const now = useMobile
            .getState()
            .current?.tabs.flatMap((t) => t.cards)
            .find((x) => x.id === c.card.id);
          if (now)
            setSaid(`${cardTitle(now)} is now ${widthOf(now, columns)} of ${columns} columns wide`);
        },
      );
    },
    menu: (c, anchor) =>
      setMenu({ id: c.card.id, rect: anchor.getBoundingClientRect(), from: anchor }),
    key: (c, a) => {
      if (a.do === 'move') actions.step(c.card.id, a.by, a.edge);
      else if (a.do === 'resize') actions.stretch(c.card.id, a.by);
      else if (a.do === 'remove') actions.remove(c.card.id);
      else openSettings(c);
    },
  };

  const pick = (c: EditCard, action: MenuAction) => {
    setMenu(null);
    if (action === 'settings') openSettings(c);
    else if (action === 'duplicate') actions.duplicate(c.card.id);
    else if (action === 'remove') actions.remove(c.card.id);
    else if (action === 'earlier') actions.step(c.card.id, -1, false);
    else if (action === 'later') actions.step(c.card.id, 1, false);
    else if (action === 'wider') actions.stretch(c.card.id, 1);
    else if (action === 'narrower') actions.stretch(c.card.id, -1);
    else if (action === 'look') setSheet({ v: 'cardlook', id: c.card.id });
    else if (action === 'add') setSheet({ v: 'add', tabId: c.tabId, afterId: c.card.id });
  };

  if (!d || d.id !== id) {
    return (
      <div className="me-bar-wrap">
        <div className="me-bar" role="status">
          <span className="me-save">
            {failed || error ? (error ?? 'This dashboard could not be opened.') : 'Opening...'}
          </span>
          <button type="button" className="btn primary me-tap me-done" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    );
  }

  const menuCard = menu ? scan.cards.find((c) => c.card.id === menu.id) : undefined;
  const widthsFor = (c: EditCard) => widthsOf(MOBILE_CARDS[c.card.kind].sizes, d.columns);
  const canAdd = canAddCard(d.tabs, scan.activeTab);
  return (
    <>
      {scan.cards.map((c) => (
        <MobileEditCard
          key={c.card.id}
          entry={c}
          helpId={helpId}
          handlers={handlers}
          menuOpen={menu?.id === c.card.id}
          sizeText={`${widthOf(c.card, d.columns)} of ${d.columns} columns wide`}
        />
      ))}
      {scan.grids.map((g) =>
        createPortal(
          <button
            key={g.tabId}
            type="button"
            className="me-add me-tap"
            disabled={!canAddCard(d.tabs, g.tabId)}
            onClick={() => setSheet({ v: 'add', tabId: g.tabId })}
          >
            <PlusIcon size={18} aria-hidden />
            Add a card
          </button>,
          g.el,
          g.tabId,
        ),
      )}
      <MobileEditToolbar
        status={status}
        error={error}
        canUndo={canUndo}
        canRedo={canRedo}
        canAdd={canAdd}
        canLook
        onAdd={() => setSheet({ v: 'add', tabId: scan.activeTab })}
        onLook={() => setSheet({ v: 'look' })}
        onAll={showAll}
        onDone={() => void done()}
      />
      <p id={helpId} className="me-sr">
        {HELP}
      </p>
      <div className="me-sr" role="status" aria-live="polite">
        {said}
      </div>
      {toast && (
        <div className="me-toast" role="status" key={toast.n}>
          <span>{toast.text}</span>
          <button
            type="button"
            className="btn me-tap"
            onClick={() => {
              useMobile.getState().actions.undo();
              setToast(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {menu && menuCard && (
        <MobileEditMenu
          title={cardTitle(menuCard.card)}
          anchor={menu.rect}
          first={menuCard.index === 0}
          last={menuCard.index === menuCard.count - 1}
          canWiden={widthsFor(menuCard).some((w) => w > widthOf(menuCard.card, d.columns))}
          canNarrow={widthsFor(menuCard).some((w) => w < widthOf(menuCard.card, d.columns))}
          canLook
          canAdd={canAddCard(d.tabs, menuCard.tabId)}
          onPick={(a) => pick(menuCard, a)}
          onClose={closeMenu}
        />
      )}
      {sheet && (
        <MobileEditSheets
          sheet={sheet}
          d={d}
          others={list ?? []}
          actions={actions}
          onSheet={setSheet}
        />
      )}
    </>
  );
}
