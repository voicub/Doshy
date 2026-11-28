'use client';
import { useMemo } from 'react';
import { cardOption } from '@/features/mobile/domain/mobile-cards.utils';
import { isSortKey, tableCardEntities } from '@/features/mobile/domain/mobile-table.utils';
import MobileTable from '@/features/mobile/presentation/mobile-table';
import { useMobile, type CardProps } from '@/features/mobile/presentation/mobile-card.context';
import { Empty } from '@/features/mobile/presentation/tile';

/** The Table card: its devices as a searchable, sortable table (options in src/features/mobile/domain/mobile-cards.utils.ts). */
export default function TableCard({ card }: CardProps) {
  const { home } = useMobile();
  // which devices a table lists changes with the plan, areas or device list, not with each state poll
  const deviceCount = Object.keys(home.states).length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ids = useMemo(
    () => tableCardEntities(card, home),
    [card, home.plan, home.areas, home.entityArea, deviceCount],
  );
  const sort = cardOption(card, 'sort');
  if (!ids.length) return <Empty>Pick the devices to show in this table.</Empty>;
  return (
    <MobileTable
      ids={ids}
      init={{
        colState: cardOption(card, 'colState') === true,
        colRoom: cardOption(card, 'colRoom') === true,
        colChanged: cardOption(card, 'colChanged') === true,
        valueOnly: cardOption(card, 'valueOnly') === true,
        sort: isSortKey(sort) ? sort : 'name',
        compact: cardOption(card, 'density') === 'compact',
        group: false,
      }}
    />
  );
}
