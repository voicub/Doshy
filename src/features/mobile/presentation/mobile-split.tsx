'use client';
import type { MobileTab } from '@/features/mobile/domain/mobile-dashboard.model';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import TabGrid from './tab-grid';

type Props = {
  tabs: MobileTab[];
  gridColumns: number;
  preview: boolean;
  onCardTap?: (cardId: string) => void;
  onPick: (tabId: string) => void;
};

/** Up to three tabs side by side on a wide screen: each a column with its own heading (a tap on the heading makes it the first column). */
export default function MobileSplit({ tabs, gridColumns, preview, onCardTap, onPick }: Props) {
  return (
    <div className="mv-split" data-n={tabs.length}>
      {tabs.map((t) => {
        const Glyph = tabIcon(t.icon);
        return (
          <section key={t.id} className="mv-col" aria-label={t.name}>
            <h2 className="mv-col-h">
              <button type="button" onClick={() => onPick(t.id)}>
                <Glyph size={18} weight="fill" aria-hidden />
                {t.name}
              </button>
            </h2>
            <TabGrid tab={t} columns={gridColumns} preview={preview} onCardTap={onCardTap} />
          </section>
        );
      })}
    </div>
  );
}
