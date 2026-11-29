'use client';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import { cardTitle, type MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import { tabOfCard } from '@/features/mobile/domain/mobile-tabs.utils';
import type { MobileSummary } from '@/features/mobile/domain/mobile-dashboard.model';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';
import type { EditActions } from '@/features/mobile/application/use-edit-actions';
import '@/core/components/ui/plan-cards.css';
import './mobile-config.css';
import './mobile-studio.css';
import MobileAddCard from './mobile-add-card';
import MobileCardSettings from './mobile-card-settings';
import MobileCardLookSheet from './mobile-card-look-sheet';
import MobileEditSheet from './mobile-edit-sheet';
import MobileLookPane from './mobile-look-pane';

/** What the edit mode's bottom sheet shows. */
export type EditSheet =
  | { v: 'settings'; id: string }
  | { v: 'add'; tabId: string; afterId?: string }
  | { v: 'look' }
  | { v: 'cardlook'; id: string };

/** The sheet of the edit mode: the card's settings (the configurator's own form), the kind chooser, the dashboard's Look or one card's Look. It follows the draft, so undo or a conflict reload that removes the card closes it. */
export default function MobileEditSheets({
  sheet,
  d,
  others,
  actions,
  onSheet,
}: {
  sheet: EditSheet;
  d: MobileDashboard;
  others: readonly MobileSummary[];
  actions: EditActions;
  onSheet: (next: EditSheet | null) => void;
}) {
  const close = () => onSheet(null);
  if (sheet.v === 'look') {
    return (
      <MobileEditSheet label="Look" onClose={close}>
        <MobileLookPane
          dashboard={d}
          onChange={(patch) => useMobile.getState().actions.edit(patch)}
        />
      </MobileEditSheet>
    );
  }
  if (sheet.v === 'add') {
    return (
      <MobileEditSheet label="What kind of card?" onClose={close}>
        <MobileAddCard
          onPick={(kind) => {
            const id = actions.add(kind, sheet.tabId, sheet.afterId);
            onSheet(id ? { v: 'settings', id } : null);
          }}
        />
      </MobileEditSheet>
    );
  }
  const tab = tabOfCard(d.tabs, sheet.id);
  const card = tab?.cards.find((c) => c.id === sheet.id);
  if (!tab || !card) return null;
  const label = MOBILE_CARDS[card.kind].label;
  if (sheet.v === 'cardlook') {
    return (
      <MobileEditSheet label={`Look of ${cardTitle(card)}`} onClose={close}>
        <MobileCardLookSheet
          card={card}
          onChange={actions.patch}
          onApplyToTab={() => actions.lookToTab(card.id)}
        />
      </MobileEditSheet>
    );
  }
  return (
    <MobileEditSheet
      label={cardTitle(card) === label ? label : `${label}: ${cardTitle(card)}`}
      onClose={close}
    >
      <MobileCardSettings
        key={card.id}
        card={card}
        columns={d.columns}
        planId={d.planId}
        selfId={d.id}
        others={others}
        tabs={d.tabs}
        tabId={tab.id}
        dashboardPad={d.style.cardPad}
        onMoveToTab={(to) => actions.toTab(card.id, to) && close()}
        onChange={actions.patch}
        onDuplicate={() => {
          const copy = actions.duplicate(card.id);
          onSheet(copy ? { v: 'settings', id: copy } : null);
        }}
        onRemove={() => {
          close();
          actions.remove(card.id);
        }}
      />
    </MobileEditSheet>
  );
}
