'use client';
import { CheckIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import {
  MAX_CARD_PAD,
  MOBILE_ACCENTS,
  STYLE_LIMITS,
  type MobileCard,
  type MobileTab,
} from '@/features/mobile/domain/mobile-dashboard.model';
import MobileCardLookSheet from './mobile-card-look-sheet';
import MobileSlider from './mobile-slider';
import MonoLabel from '@/core/components/ui/mono-label';
import { PLAN_COLORS } from '@/features/plans/presentation/plan-glyph';

const SWATCH: Record<string, string | undefined> = Object.fromEntries(
  PLAN_COLORS.map((c) => [c.label.toLowerCase(), c.value]),
);
const NAME = (a: string) => a.charAt(0).toUpperCase() + a.slice(1);

/** Leave a key out of a card instead of storing `undefined` (the saved JSON should not carry empty overrides). */
const without = (card: MobileCard, key: 'pad' | 'accent'): MobileCard => {
  const next = { ...card };
  delete next[key];
  return next;
};

/**
 * One card's own look and place: the tab it lives on, its padding (else the dashboard's), and its accent colour (else the dashboard's). Each override has a plain way back to
 * "same as the dashboard". `dashboardPad` is shown as the starting value when an override is switched on.
 */
export default function MobileCardLook({
  card,
  tabs,
  tabId,
  dashboardPad,
  onChange,
  onMoveToTab,
  onApplyLookToTab,
}: {
  card: MobileCard;
  tabs: readonly MobileTab[];
  tabId: string;
  dashboardPad: number;
  onChange: (next: MobileCard) => void;
  onMoveToTab: (tabId: string) => void;
  onApplyLookToTab?: () => void;
}) {
  const tabSel = useId();
  const own = card.pad !== undefined;
  return (
    <div className="mc-settings mc-look">
      <MonoLabel>Look of this card</MonoLabel>
      {tabs.length > 1 && (
        <div className="field">
          <label htmlFor={tabSel}>
            <MonoLabel>On tab</MonoLabel>
          </label>
          <select id={tabSel} value={tabId} onChange={(e) => onMoveToTab(e.target.value)}>
            {tabs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <label className="mc-check">
        <input
          type="checkbox"
          checked={own}
          onChange={(e) =>
            onChange(e.target.checked ? { ...card, pad: dashboardPad } : without(card, 'pad'))
          }
        />
        <span>Own padding inside this card</span>
      </label>
      {own && (
        <MobileSlider
          label="Padding"
          value={card.pad ?? dashboardPad}
          min={0}
          max={Math.min(MAX_CARD_PAD, STYLE_LIMITS.cardPad)}
          onChange={(pad) => onChange({ ...card, pad })}
        />
      )}
      {/* only a card that already has one of the old named accents shows them: new accents are any colour (Own accent colour below) */}
      {card.accent && (
        <div className="mc-size" role="radiogroup" aria-label="Accent colour of this card">
          <MonoLabel>Accent colour</MonoLabel>
          <div className="pl-grid">
            <button
              type="button"
              role="radio"
              aria-checked={!card.accent}
              aria-label="Same as the dashboard"
              title="Same as the dashboard"
              className="pl-swatch none"
              onClick={() => onChange(without(card, 'accent'))}
            >
              {!card.accent && <CheckIcon size={14} weight="bold" aria-hidden />}
            </button>
            {MOBILE_ACCENTS.filter((a) => a !== '').map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={card.accent === a}
                aria-label={NAME(a)}
                title={NAME(a)}
                className="pl-swatch"
                style={{ background: SWATCH[a] }}
                onClick={() => onChange({ ...card, accent: a })}
              >
                {card.accent === a && <CheckIcon size={14} weight="bold" aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
      <MobileCardLookSheet card={card} onChange={onChange} onApplyToTab={onApplyLookToTab} />
    </div>
  );
}
