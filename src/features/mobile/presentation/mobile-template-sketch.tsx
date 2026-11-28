import { useMemo, type CSSProperties } from 'react';
import { cardSpan, cssVarsOf } from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import {
  buildTemplate,
  type MobileTemplateId,
} from '@/features/mobile/domain/mobile-templates.utils';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import { cardIcon } from '@/features/mobile/domain/mobile-card-icons.utils';

const TALL = new Set(['graph', 'energyflow', 'presence', 'table', 'embed', 'cameras', 'weather']);
const SHOWN = 7;

/**
 * A drawing of what a template makes, built from the template itself (`buildTemplate`): its tab bar, and the first tab's cards as blocks with their kind's icon, in the
 * template's own spacing and corner style. Decorative (the name and hint beside it carry the meaning), so it cannot drift from what Create then makes.
 */
export default function MobileTemplateSketch({ id }: { id: MobileTemplateId }) {
  const t = useMemo(() => buildTemplate(id), [id]);
  const tab = t.tabs[0];
  return (
    <div
      className="mc-sketch"
      style={cssVarsOf(t.style) as CSSProperties}
      data-glass={t.style.glass}
      aria-hidden
    >
      {t.tabs.length > 1 && (
        <div className="mc-sketch-tabs">
          {t.tabs.slice(0, 5).map((x, i) => {
            const Glyph = tabIcon(x.icon);
            return (
              <span key={x.id} data-on={i === 0}>
                <Glyph size={7} />
              </span>
            );
          })}
        </div>
      )}
      <div className="mc-sketch-grid" style={{ gridTemplateColumns: `repeat(${t.columns}, 1fr)` }}>
        {tab.cards.length === 0 && <span className="mc-sketch-empty" />}
        {tab.cards.slice(0, SHOWN).map((c) => {
          const Glyph = cardIcon(MOBILE_CARDS[c.kind].icon);
          return (
            <span
              key={c.id}
              className="mc-sketch-card"
              data-tall={TALL.has(c.kind)}
              style={{ gridColumn: `span ${cardSpan(c, t.columns)}` }}
            >
              <Glyph size={11} />
            </span>
          );
        })}
      </div>
    </div>
  );
}
