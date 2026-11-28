'use client';
import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import type { MobileTab } from '@/features/mobile/domain/mobile-dashboard.model';

/** The data type a card row carries while it is dragged, so a tab chip knows a card (and not a link or a file) is over it. */
export const CARD_DRAG = 'application/x-doshy-card';

/**
 * The editor's row of tab chips: the one you pick is the one whose cards the list shows (and the preview opens). A card row dragged onto a chip moves the card there;
 * the card's own settings have a Tab choice for touch, where native drag and drop does not start from a finger.
 */
export default function MobileTabBar({
  tabs,
  activeId,
  canAdd,
  onSelect,
  onAdd,
  onDropCard,
}: {
  tabs: readonly MobileTab[];
  activeId: string;
  canAdd: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDropCard: (cardId: string, tabId: string) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="mc-tabbar" role="tablist" aria-label="Tabs of this dashboard">
      {tabs.map((t) => {
        const Glyph = tabIcon(t.icon);
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`mc-tab-${t.id}`}
            aria-selected={t.id === activeId}
            data-over={over === t.id}
            onClick={() => onSelect(t.id)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes(CARD_DRAG)) {
                e.preventDefault();
                setOver(t.id);
              }
            }}
            onDragLeave={() => setOver((o) => (o === t.id ? null : o))}
            onDrop={(e) => {
              const id = e.dataTransfer.getData(CARD_DRAG);
              setOver(null);
              if (id) {
                e.preventDefault();
                onDropCard(id, t.id);
              }
            }}
          >
            <Glyph size={16} aria-hidden />
            <span>{t.name}</span>
            <small>{t.cards.length}</small>
          </button>
        );
      })}
      <button
        type="button"
        className="mc-tabadd"
        aria-label="Add a tab"
        title={canAdd ? 'Add a tab' : 'A dashboard holds up to 12 tabs'}
        disabled={!canAdd}
        onClick={onAdd}
      >
        <PlusIcon size={16} aria-hidden />
      </button>
    </div>
  );
}
