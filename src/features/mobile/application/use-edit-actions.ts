import { useMemo, useRef } from 'react';
import {
  cardTitle,
  moveCard,
  newCard,
  newCardId,
  type MobileCard,
  type MobileCardKind,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import {
  keyTarget,
  stepWidth,
  storedSize,
  widthsOf,
} from '@/features/mobile/domain/mobile-edit.utils';
import {
  canAddCard,
  moveCardToTab,
  setTabCards,
  tabOfCard,
} from '@/features/mobile/domain/mobile-tabs.utils';
import type { Draft } from '@/features/mobile/domain/mobile-history.utils';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';

type Hooks = {
  /** a sentence for the screen reader's live region */
  say: (text: string) => void;
  /** a card that was removed and can be brought back with undo */
  removed: (title: string) => void;
  /** the card that should hold the keyboard focus once the page has drawn the change */
  focus: (cardId: string | null) => void;
};

const dashboard = () => useMobile.getState().current;
const edit = (patch: Partial<Draft>) => useMobile.getState().actions.edit(patch);

export type EditActions = {
  patch: (next: MobileCard) => void;
  /** Move to place `to` (0-based) of its tab. */
  move: (id: string, to: number) => void;
  /** One place earlier or later, or all the way with `edge`. */
  step: (id: string, by: -1 | 1, edge: boolean) => void;
  /** Show the card `columns` wide (one of the widths its kind offers). */
  resize: (id: string, columns: number, quiet?: boolean) => void;
  /** One width step wider or narrower. */
  stretch: (id: string, by: -1 | 1) => void;
  duplicate: (id: string) => string | null;
  remove: (id: string) => void;
  /** A new card of `kind` at the end of tab `tabId`, or right after card `afterId`. Returns its id, null when the tab is full. */
  add: (kind: MobileCardKind, tabId: string, afterId?: string) => string | null;
  /** Move the card to another tab (its end). False when that tab is full. */
  toTab: (id: string, tabId: string) => boolean;
  /** Give every card of the tab of card `id` the same look as that card. */
  lookToTab: (id: string) => void;
};

/** The card `id` with its tab and place, read from the store's draft at the moment of the call (never from a stale render). */
function find(id: string) {
  const d = dashboard();
  const tab = d && tabOfCard(d.tabs, id);
  const index = tab ? tab.cards.findIndex((c) => c.id === id) : -1;
  const card = tab?.cards[index];
  return d && tab && card ? { d, tab, card, index } : null;
}

/** How wide a card is drawn, in columns. */
export const widthOf = (card: Pick<MobileCard, 'size'>, columns: number) =>
  Math.min(card.size, columns);

/**
 * Every change the edit mode makes to the draft, each one an `edit` on the shared store (so saving, undo, redo and conflicts are the configurator's). They
 * also say what happened for the live region and tell the screen where the keyboard focus belongs.
 */
export function useEditActions({ say, removed, focus }: Hooks): EditActions {
  const hooks = useRef({ say, removed, focus });
  hooks.current = { say, removed, focus };
  return useMemo(() => {
    const setCards = (tabId: string, cards: MobileCard[]) => {
      const d = dashboard();
      if (d) edit({ tabs: setTabCards(d.tabs, tabId, cards) });
    };
    const patch = (next: MobileCard) => {
      const f = find(next.id);
      if (f)
        setCards(
          f.tab.id,
          f.tab.cards.map((c) => (c.id === next.id ? next : c)),
        );
    };
    const api: EditActions = {
      patch,
      move(id: string, to: number): void {
        const f = find(id);
        if (!f) return;
        const end = Math.min(Math.max(to, 0), f.tab.cards.length - 1);
        if (end === f.index) return;
        setCards(f.tab.id, moveCard(f.tab.cards, f.index, end));
        hooks.current.say(
          `Moved ${cardTitle(f.card)} to position ${end + 1} of ${f.tab.cards.length}`,
        );
        hooks.current.focus(id);
      },
      step(id: string, by: -1 | 1, edge: boolean): void {
        const f = find(id);
        if (f) api.move(id, keyTarget(f.index, f.tab.cards.length, by, edge));
      },
      resize(id: string, columns: number, quiet = false): void {
        const f = find(id);
        if (!f) return;
        const size = storedSize(MOBILE_CARDS[f.card.kind].sizes, columns, f.d.columns);
        if (size === f.card.size) return;
        patch({ ...f.card, size: size as MobileCard['size'] });
        if (!quiet)
          hooks.current.say(
            `${cardTitle(f.card)} is now ${columns} of ${f.d.columns} columns wide`,
          );
      },
      stretch(id: string, by: -1 | 1): void {
        const f = find(id);
        if (!f) return;
        const widths = widthsOf(MOBILE_CARDS[f.card.kind].sizes, f.d.columns);
        api.resize(id, stepWidth(widths, widthOf(f.card, f.d.columns), by));
      },
      duplicate(id: string): string | null {
        const f = find(id);
        if (!f || !canAddCard(f.d.tabs, f.tab.id)) {
          hooks.current.say('This tab is full: no room for a copy');
          return null;
        }
        const copy: MobileCard = {
          ...f.card,
          id: newCardId(),
          title: f.card.title ? `${f.card.title} copy` : undefined,
        };
        setCards(f.tab.id, [
          ...f.tab.cards.slice(0, f.index + 1),
          copy,
          ...f.tab.cards.slice(f.index + 1),
        ]);
        hooks.current.say(`Duplicated ${cardTitle(f.card)}`);
        hooks.current.focus(copy.id);
        return copy.id;
      },
      remove(id: string) {
        const f = find(id);
        if (!f) return;
        setCards(
          f.tab.id,
          f.tab.cards.filter((c) => c.id !== id),
        );
        const near = f.tab.cards[f.index + 1] ?? f.tab.cards[f.index - 1];
        hooks.current.focus(near?.id ?? null);
        hooks.current.removed(cardTitle(f.card));
      },
      add(kind: MobileCardKind, tabId: string, afterId?: string): string | null {
        const d = dashboard();
        const tab = d?.tabs.find((t) => t.id === tabId);
        if (!d || !tab || !canAddCard(d.tabs, tabId)) {
          hooks.current.say('This tab is full: no room for another card');
          return null;
        }
        const card = newCard(kind);
        const at = afterId ? tab.cards.findIndex((c) => c.id === afterId) + 1 : tab.cards.length;
        setCards(tabId, [...tab.cards.slice(0, at), card, ...tab.cards.slice(at)]);
        hooks.current.say(`Added ${cardTitle(card)}`);
        return card.id;
      },
      toTab(id: string, tabId: string): boolean {
        const d = dashboard();
        if (!d) return false;
        const next = moveCardToTab(d.tabs, id, tabId);
        if (next === d.tabs) return false;
        edit({ tabs: next });
        hooks.current.say(`Moved to the tab ${next.find((t) => t.id === tabId)?.name ?? ''}`);
        return true;
      },
      lookToTab(id: string) {
        const f = find(id);
        if (f)
          setCards(
            f.tab.id,
            f.tab.cards.map((c) => ({ ...c, look: f.card.look })),
          );
      },
    };
    return api;
  }, []);
}
