'use client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretRightIcon,
  DotsSixVerticalIcon,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { cardTitle, type MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import { cardSummary } from '@/features/mobile/domain/mobile-config-text.utils';
import { CARD_DRAG } from './mobile-tab-bar';
import { cardIcon } from '@/features/mobile/domain/mobile-card-icons.utils';

/**
 * The cards of the dashboard, in order. Reorder by dragging the grip (mouse) or with Move up / Move down (keyboard and touch); a row opens that card's settings. A row dragged onto a tab chip (MobileTabBar) moves to that tab.
 * Native drag and drop does not start from a finger, which is why the two buttons are always there.
 */
export default function MobileCardList({
  cards,
  columns,
  onSelect,
  onMove,
}: {
  cards: readonly MobileCard[];
  columns: number;
  onSelect: (id: string) => void;
  onMove: (from: number, to: number) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const from = useRef<number | null>(null); // the row being dragged, kept in a ref too: drag events can follow each other faster than a render
  const end = () => {
    from.current = null;
    setDrag(null);
    setOver(null);
  };
  const refocus = useRef<string | null>(null);
  const list = useRef<HTMLOListElement>(null);

  // after a button move the row has been re-inserted: give the same button focus again so repeated presses keep working
  useEffect(() => {
    if (!refocus.current) return;
    const el = list.current?.querySelector<HTMLElement>(`[data-focus="${refocus.current}"]`);
    refocus.current = null;
    el?.focus({ preventScroll: false });
  });

  return (
    <ol ref={list} className="mc-cards" aria-label="Cards on this dashboard">
      {cards.map((card, i) => {
        const spec = MOBILE_CARDS[card.kind];
        const Glyph = cardIcon(spec.icon);
        const title = cardTitle(card);
        const step = (by: -1 | 1, which: 'up' | 'down') => {
          refocus.current = `${card.id}:${which}`;
          onMove(i, i + by);
        };
        return (
          <li
            key={card.id}
            className="mc-card"
            data-dragging={drag === i}
            data-over={
              over === i && drag !== null && drag !== i
                ? drag < i
                  ? 'after'
                  : 'before'
                : undefined
            }
            draggable
            onDragStart={(e) => {
              from.current = i;
              setDrag(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', card.id);
              e.dataTransfer.setData(CARD_DRAG, card.id);
            }}
            onDragOver={(e) => {
              if (from.current === null) return;
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (from.current !== null && from.current !== i) onMove(from.current, i);
              end();
            }}
            onDragEnd={end}
          >
            <span className="mc-grip" aria-hidden title="Drag to reorder">
              <DotsSixVerticalIcon size={18} />
            </span>
            <button
              type="button"
              className="mc-open"
              aria-label={`Edit ${title}`}
              onClick={() => onSelect(card.id)}
            >
              <span className="mc-glyph">
                <Glyph size={20} aria-hidden />
              </span>
              <span className="mc-card-text">
                <b>{title}</b>
                <small>{cardSummary(card)}</small>
              </span>
              <span
                className="mc-width"
                aria-hidden
                title={`Takes ${Math.min(card.size, columns)} of ${columns} columns`}
              >{`${Math.min(card.size, columns)}/${columns}`}</span>
              <CaretRightIcon size={14} aria-hidden className="mc-caret" />
            </button>
            <span className="mc-move">
              <button
                type="button"
                className="icon-btn"
                data-focus={`${card.id}:up`}
                aria-label={`Move ${title} up`}
                disabled={i === 0}
                onClick={() => step(-1, 'up')}
              >
                <ArrowUpIcon size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="icon-btn"
                data-focus={`${card.id}:down`}
                aria-label={`Move ${title} down`}
                disabled={i === cards.length - 1}
                onClick={() => step(1, 'down')}
              >
                <ArrowDownIcon size={16} aria-hidden />
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
