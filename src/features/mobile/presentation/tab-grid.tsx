'use client';
import { cardSpan, type MobileTab } from '@/features/mobile/domain/mobile-dashboard.model';
import CardBody from './card-body';
import CardFrame from './card-frame';
import { Empty } from './tile';

type Props = {
  tab: Pick<MobileTab, 'cards'>;
  columns: number;
  preview: boolean;
  onCardTap?: (cardId: string) => void;
};

/** The cards of one tab on a CSS grid (a card's size is its column span, wider than the grid = full width). */
export default function TabGrid({ tab, columns, preview, onCardTap }: Props) {
  if (tab.cards.length === 0) return <Empty>No cards yet.</Empty>;
  return (
    <div className="mv-grid" data-cols={columns}>
      {tab.cards.map((card) => (
        <CardFrame
          key={card.id}
          card={card}
          span={cardSpan(card, columns)}
          preview={preview}
          onTap={onCardTap}
        >
          <CardBody card={card} />
        </CardFrame>
      ))}
    </div>
  );
}
