'use client';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  DeviceMobileIcon,
  PencilSimpleIcon,
  PlusIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  MAX_CARDS,
  MAX_TOTAL_CARDS,
  allCards,
  moveCard,
  newCard,
  newCardId,
  cardTitle,
  type MobileCard,
  type MobileCardKind,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import { useMobile, type SaveStatus } from '@/features/mobile/application/mobile-dashboards.store';
import {
  addTab,
  canAddCard,
  canAddTab,
  moveCardToTab,
  newTab,
  setTabCards,
  tabById,
  tabOfCard,
} from '@/features/mobile/domain/mobile-tabs.utils';
import MobileAddCard from './mobile-add-card';
import MobileCardList from './mobile-card-list';
import MobileCardSettings from './mobile-card-settings';
import MobileLink from './mobile-link';
import MobileLookPane from './mobile-look-pane';
import MobilePreview from './mobile-preview';
import MobileSettings from './mobile-settings';
import MobileStylePane from './mobile-style-pane';
import MobileTabBar from './mobile-tab-bar';
import MobileTabsPane from './mobile-tabs-pane';
import { applyCardLook } from '@/features/mobile/domain/mobile-look-edit.utils';
import MonoLabel from '@/core/components/ui/mono-label';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';

type Tab = 'cards' | 'tabs' | 'look' | 'style' | 'settings' | 'phone';
/** What the side column shows: a tab, the kind chooser, or one card's settings. */
type Side = { v: Tab } | { v: 'add' } | { v: 'card'; id: string };

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: 'Saved',
  saving: 'Saving...',
  saved: 'Saved',
  conflict: 'Conflict',
  error: 'Not saved',
};

function SaveBadge({ status }: { status: SaveStatus }) {
  return (
    <span className="mc-save" data-status={status} role="status" aria-live="polite">
      {SAVE_TEXT[status]}
    </span>
  );
}

/**
 * Edits one mobile dashboard: its tabs, the cards of each (add, reorder, settings, move to another tab, remove, duplicate), the style, settings, a live preview of the draft at phone, tablet or wide size, undo and redo.
 * Every change goes through the mobile store, which saves it a moment later; leaving the editor sends what is pending.
 */
export default function MobileConfigEditor({
  id,
  onBack,
  onClose,
}: {
  id: number;
  onBack?: () => void;
  onClose: () => void;
}) {
  const d = useMobile((s) => s.current);
  const status = useMobile((s) => s.status);
  const error = useMobile((s) => s.error);
  const canUndo = useMobile((s) => s.canUndo);
  const canRedo = useMobile((s) => s.canRedo);
  const list = useMobile((s) => s.list);
  const [side, setSide] = useState<Side>({ v: 'cards' });
  const [pane, setPane] = useState<'edit' | 'preview'>('edit');
  const [guide, setGuide] = useState(false); // a spacing slider is being used: the preview outlines the page padding
  const [loadFailed, setLoadFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const loaded = d !== null;
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, [loaded]); // so Escape and Ctrl+Z work before the first click

  useEffect(() => {
    const { current, actions } = useMobile.getState();
    let live = true; // the answer of an earlier effect (React StrictMode, a quick id change) must not decide `loadFailed`
    if (current?.id !== id) void actions.open(id).then((ok) => live && setLoadFailed(!ok));
    return () => {
      live = false;
      void useMobile.getState().actions.flush(true); // what is pending is sent; the draft stays in the store while the configurator is open
    };
  }, [id]);

  const tabs = useMemo(() => d?.tabs ?? [], [d]);
  const [tabId, setTabId] = useState('');
  const active = tabs.length ? tabById(tabs, tabId) : undefined;
  const cards = active?.cards ?? [];
  const everyCard = useMemo(() => allCards({ tabs }), [tabs]);
  const [moved, setMoved] = useState<string | null>(null);
  useEffect(() => {
    if (!moved) return;
    const t = setTimeout(() => setMoved(null), 4000);
    return () => clearTimeout(t);
  }, [moved]);
  const edit = useMobile.getState().actions.edit;
  const selected = side.v === 'card' ? everyCard.find((c) => c.id === side.id) : undefined;
  const selectedTab = selected ? tabOfCard(tabs, selected.id) : undefined;
  const sideNow: Side = side.v === 'card' && !selected ? { v: 'cards' } : side;

  const setCards = (next: MobileCard[]) =>
    active && edit({ tabs: setTabCards(tabs, active.id, next) });
  const addCard = (kind: MobileCardKind) => {
    if (!active || !canAddCard(tabs, active.id)) return;
    const card = newCard(kind);
    setCards([...cards, card]);
    setSide({ v: 'card', id: card.id });
  };
  const patchCard = (next: MobileCard) => {
    const t = tabOfCard(tabs, next.id);
    if (t)
      edit({
        tabs: setTabCards(
          tabs,
          t.id,
          t.cards.map((c) => (c.id === next.id ? next : c)),
        ),
      });
  };
  const removeCard = (cardId: string) => {
    const t = tabOfCard(tabs, cardId);
    if (t)
      edit({
        tabs: setTabCards(
          tabs,
          t.id,
          t.cards.filter((c) => c.id !== cardId),
        ),
      });
    setSide({ v: 'cards' });
  };
  const duplicateCard = (card: MobileCard) => {
    const t = tabOfCard(tabs, card.id);
    if (!t || !canAddCard(tabs, t.id)) return;
    const i = t.cards.indexOf(card);
    const copy: MobileCard = {
      ...card,
      id: newCardId(),
      title: card.title ? `${card.title} copy` : undefined,
    };
    edit({
      tabs: setTabCards(tabs, t.id, [...t.cards.slice(0, i + 1), copy, ...t.cards.slice(i + 1)]),
    });
    setSide({ v: 'card', id: copy.id });
  };
  const applyLookToTab = (card: MobileCard) => {
    const t = tabOfCard(tabs, card.id);
    if (t) edit({ tabs: setTabCards(tabs, t.id, applyCardLook(t.cards, card.look)) });
  };
  const nameOf = (id: string) => tabs.find((t) => t.id === id)?.name ?? '';
  const sendCard = (cardId: string, toTab: string, follow: boolean) => {
    const next = moveCardToTab(tabs, cardId, toTab);
    if (next === tabs) return setMoved('That tab is full: a tab holds up to 40 cards.');
    edit({ tabs: next });
    setMoved(`Moved to the tab "${nameOf(toTab)}".`);
    if (follow) setTabId(toTab);
  };
  const showCard = (cardId: string) => {
    const t = tabOfCard(tabs, cardId);
    if (t) setTabId(t.id);
    setSide({ v: 'card', id: cardId });
    setPane('edit');
  };

  const key = (e: KeyboardEvent) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation(); // plain keys belong to this screen, not to the shortcuts of the page behind it
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (isTypingTarget(e.target)) return void (e.target as HTMLElement).blur();
      if (sideNow.v === 'card' || sideNow.v === 'add') setSide({ v: 'cards' });
      else onClose();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isTypingTarget(e.target)) {
      e.preventDefault();
      if (e.shiftKey) useMobile.getState().actions.redo();
      else useMobile.getState().actions.undo();
    }
  };

  if (!d) {
    return (
      <div
        ref={root}
        tabIndex={-1}
        className="mc"
        role="dialog"
        aria-label="Edit mobile dashboard"
        onKeyDown={key}
      >
        <header className="mc-bar">
          <h2 className="mc-title">Mobile dashboard</h2>
          <button type="button" className="icon-btn mc-x" aria-label="Close" onClick={onClose}>
            <XIcon size={18} />
          </button>
        </header>
        <div className="mc-center" role="status">
          {loadFailed || error ? (
            <>
              <p>{error ?? 'This dashboard could not be opened.'}</p>
              <button type="button" className="btn" onClick={onBack ?? onClose}>
                Back
              </button>
            </>
          ) : (
            <p>Opening the dashboard...</p>
          )}
        </div>
      </div>
    );
  }

  const others = list ?? [];
  const full = !active || !canAddCard(tabs, active.id);
  const fullWhy =
    cards.length >= MAX_CARDS
      ? `A tab holds up to ${MAX_CARDS} cards.`
      : `A dashboard holds up to ${MAX_TOTAL_CARDS} cards in all.`;
  return (
    <div
      ref={root}
      tabIndex={-1}
      className="mc"
      role="dialog"
      aria-label={`Edit ${d.name}`}
      onKeyDown={key}
      data-pane={pane}
    >
      <header className="mc-bar">
        {onBack && (
          <button
            type="button"
            className="icon-btn mc-x"
            aria-label="Back to all mobile dashboards"
            onClick={onBack}
          >
            <ArrowLeftIcon size={18} />
          </button>
        )}
        <h2 className="mc-title">{d.name}</h2>
        <button
          type="button"
          className="btn mc-flip"
          aria-pressed={pane === 'preview'}
          onClick={() => setPane(pane === 'edit' ? 'preview' : 'edit')}
        >
          {pane === 'edit' ? (
            <>
              <DeviceMobileIcon size={16} aria-hidden />
              Preview
            </>
          ) : (
            <>
              <PencilSimpleIcon size={16} aria-hidden />
              Edit
            </>
          )}
        </button>
        <button type="button" className="icon-btn mc-x" aria-label="Close" onClick={onClose}>
          <XIcon size={18} />
        </button>
      </header>
      <div className="mc-sub">
        <button
          type="button"
          className="btn"
          disabled={!canUndo}
          onClick={() => useMobile.getState().actions.undo()}
        >
          <ArrowCounterClockwiseIcon size={16} aria-hidden />
          Undo
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canRedo}
          onClick={() => useMobile.getState().actions.redo()}
        >
          <ArrowClockwiseIcon size={16} aria-hidden />
          Redo
        </button>
        <SaveBadge status={status} />
      </div>
      {status === 'conflict' && (
        <div className="mc-banner" role="alert">
          <span>
            Someone else changed this dashboard on another device. Your last edits here were not
            saved.
          </span>
          <button
            type="button"
            className="btn primary"
            onClick={() => useMobile.getState().actions.reloadAfterConflict()}
          >
            Reload their version
          </button>
        </div>
      )}
      {status === 'error' && error && (
        <div className="mc-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn"
            onClick={() => void useMobile.getState().actions.flush()}
          >
            Try again
          </button>
        </div>
      )}
      <div className="mc-body">
        <section className="mc-side" aria-label="Edit">
          {(sideNow.v === 'cards' ||
            sideNow.v === 'tabs' ||
            sideNow.v === 'look' ||
            sideNow.v === 'style' ||
            sideNow.v === 'settings' ||
            sideNow.v === 'phone') && (
            <div className="mc-tabs" role="tablist" aria-label="What to edit">
              {(
                [
                  ['cards', `Cards (${everyCard.length})`],
                  ['tabs', `Tabs (${tabs.length})`],
                  ['look', 'Look'],
                  ['style', 'Spacing'],
                  ['settings', 'Settings'],
                  ['phone', 'Phone'],
                ] as const
              ).map(([t, label]) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={sideNow.v === t}
                  onClick={() => setSide({ v: t })}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {sideNow.v === 'cards' && active && (
            <div className="mc-pane">
              <MobileTabBar
                tabs={tabs}
                activeId={active.id}
                canAdd={canAddTab(tabs)}
                onSelect={setTabId}
                onAdd={() => {
                  const t = newTab(tabs);
                  edit({ tabs: addTab(tabs, t) });
                  setTabId(t.id);
                }}
                onDropCard={(cid, to) => sendCard(cid, to, false)}
              />
              {moved && (
                <p className="hint" role="status">
                  {moved}
                </p>
              )}
              {cards.length === 0 && (
                <p className="mc-empty">
                  {tabs.length > 1 ? `No cards on "${active.name}" yet.` : 'No cards yet.'} Add one
                  and it shows up in the preview.
                </p>
              )}
              <MobileCardList
                cards={cards}
                columns={d.columns}
                onSelect={(cid) => setSide({ v: 'card', id: cid })}
                onMove={(from, to) => setCards(moveCard(cards, from, to))}
              />
              <button
                type="button"
                className="btn primary mc-add"
                disabled={full}
                onClick={() => setSide({ v: 'add' })}
              >
                <PlusIcon size={14} aria-hidden />
                Add a card
              </button>
              {full && <p className="hint">{fullWhy}</p>}
            </div>
          )}
          {sideNow.v === 'add' && (
            <div className="mc-pane">
              <button type="button" className="btn mc-back" onClick={() => setSide({ v: 'cards' })}>
                <ArrowLeftIcon size={14} aria-hidden />
                Back to cards
              </button>
              <MonoLabel>
                {tabs.length > 1 && active
                  ? `Add to "${active.name}": what kind of card?`
                  : 'What kind of card?'}
              </MonoLabel>
              <MobileAddCard onPick={addCard} />
            </div>
          )}
          {sideNow.v === 'card' && selected && selectedTab && (
            <div className="mc-pane">
              <button type="button" className="btn mc-back" onClick={() => setSide({ v: 'cards' })}>
                <ArrowLeftIcon size={14} aria-hidden />
                Back to cards
              </button>
              <h3 className="mc-h">
                {cardTitle(selected) === MOBILE_CARDS[selected.kind].label
                  ? cardTitle(selected)
                  : `${MOBILE_CARDS[selected.kind].label}: ${cardTitle(selected)}`}
              </h3>
              <MobileCardSettings
                key={selected.id}
                card={selected}
                columns={d.columns}
                planId={d.planId}
                selfId={d.id}
                others={others}
                tabs={tabs}
                tabId={selectedTab.id}
                dashboardPad={d.style.cardPad}
                onMoveToTab={(to) => sendCard(selected.id, to, true)}
                onChange={patchCard}
                onDuplicate={() => duplicateCard(selected)}
                onRemove={() => removeCard(selected.id)}
                onApplyLookToTab={() => applyLookToTab(selected)}
              />
            </div>
          )}
          {sideNow.v === 'tabs' && (
            <div className="mc-pane">
              <MobileTabsPane
                tabs={tabs}
                layout={d.layout}
                onChange={(patch) => edit(patch)}
                onUndo={() => useMobile.getState().actions.undo()}
                onPick={setTabId}
              />
            </div>
          )}
          {sideNow.v === 'look' && (
            <div className="mc-pane">
              <MobileLookPane dashboard={d} onChange={(patch) => edit(patch)} />
            </div>
          )}
          {sideNow.v === 'style' && (
            <div className="mc-pane">
              <MobileStylePane
                style={d.style}
                motion={d.motion}
                look={d.look}
                onChange={(patch) => edit(patch)}
                onGuide={setGuide}
              />
            </div>
          )}
          {sideNow.v === 'settings' && (
            <div className="mc-pane">
              <MobileSettings d={d} onChange={(patch) => edit(patch)} />
            </div>
          )}
          {sideNow.v === 'phone' && (
            <div className="mc-pane">
              <MobileLink id={d.id} />
            </div>
          )}
        </section>
        <section className="mc-preview" aria-label="Preview on a phone">
          <MobilePreview
            dashboard={d}
            tabId={active?.id ?? ''}
            onTab={setTabId}
            onCardTap={showCard}
            guide={guide ? d.style.padding : null}
          />
        </section>
      </div>
    </div>
  );
}
