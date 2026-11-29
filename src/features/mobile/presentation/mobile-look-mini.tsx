'use client';
import { useMemo, type CSSProperties } from 'react';
import type { MobileStyle } from '@/features/mobile/domain/mobile-dashboard.model';
import type { CardStyle, MobileLook } from '@/features/mobile/domain/mobile-look.model';
import { lookCssVars } from '@/features/mobile/domain/mobile-look-css.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import './mobile-look-mini.css';

/**
 * A look drawn small, from the same `--ml-*` custom properties the viewer root carries (`lookCssVars`), so what a person picks is what the page will show. Static
 * on purpose (no blur, no animation: twelve of them sit in the gallery and a Raspberry Pi has to scroll it); `card` swaps the card style of the sample, which is how the
 * card style chooser draws each style in the colours of the current look.
 */
export default function MobileLookMini({
  look,
  light,
  style,
  card,
  only = false,
}: {
  look: MobileLook | undefined;
  light: boolean;
  style: Pick<MobileStyle, 'radius' | 'glass' | 'glow'>;
  card?: CardStyle;
  /** just one card on the background (a style tile) instead of the whole page */
  only?: boolean;
}) {
  const r = useMemo(() => resolveLook(look, light, 'low', style), [look, light, style]);
  const vars = useMemo(() => lookCssVars(r) as CSSProperties, [r]);
  const cs = card ?? r.card.style;
  const cards = only ? [0] : [0, 1, 2, 3];
  return (
    <div
      className="ml-mini"
      style={vars}
      data-bg={r.background.kind}
      data-corners={r.shape.corners}
      data-nav={r.nav.kind}
      data-only={only ? '1' : undefined}
      aria-hidden
    >
      <i className="ml-mini-bg" />
      {!only && (
        <span className="ml-mini-hero" data-hero={r.hero.style}>
          <b />
          <u />
        </span>
      )}
      <div className="ml-mini-grid">
        {cards.map((i) => (
          <span key={i} className="ml-mini-card" data-cs={cs}>
            <u />
            <s />
          </span>
        ))}
      </div>
      {!only && (
        <em className="ml-mini-nav">
          <s />
          <s />
          <s />
        </em>
      )}
    </div>
  );
}
