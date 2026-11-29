'use client';
import { Component, useMemo, type ErrorInfo, type KeyboardEvent, type ReactNode } from 'react';
import { cardIcon } from '@/features/mobile/domain/mobile-card-icons.utils';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import { cardCssVars, cardTitle } from '@/features/mobile/domain/mobile-dashboard.model';
import { MOBILE_CARDS } from '@/features/mobile/domain/mobile-cards.utils';
import { cardLookProps } from '@/features/mobile/domain/mobile-look-css.utils';
import { useResolvedLook } from './mobile-card.context';
import { useMotionLevel } from './motion.context';
import './mobile-motion.css';
import './mobile-variants.css';
import './mobile-skin-cards.css';

/** One card that cannot be drawn (a hand-edited or newer saved card) must not blank the whole dashboard. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(e: Error, info: ErrorInfo) {
    console.warn('A mobile card could not be drawn', e.message, info.componentStack);
  }
  override render() {
    return this.state.failed ? (
      <p className="mv-empty">This card could not be shown.</p>
    ) : (
      this.props.children
    );
  }
}

type Props = {
  card: MobileCard;
  span: number;
  /** the configurator's preview: the card is one big "edit me" button */ preview: boolean;
  onTap?: (id: string) => void;
  children: ReactNode;
};

/** The frame of a card: its icon and title, `span` columns wide. In the preview the whole card selects itself instead of working. */
export default function CardFrame({ card, span, preview, onTap, children }: Props) {
  const title = cardTitle(card);
  const level = useMotionLevel();
  const look = useResolvedLook();
  // Classic cards keep the old stylesheets; a card with its own style override takes the new chrome even there
  const { vars, skin } = useMemo(() => {
    const own = cardLookProps(look, card.look);
    const accent = own.vars['--ml-accent'];
    return {
      vars: accent
        ? { ...own.vars, '--mv-a': accent, '--mv-a-rgb': own.vars['--ml-accent-rgb'] }
        : own.vars,
      skin:
        look.inheritTheme && !card.look?.style
          ? undefined
          : (own.attrs['data-ml-card'] ?? look.card.style),
    };
  }, [look, card.look]);
  const Glyph = cardIcon(MOBILE_CARDS[card.kind].icon);
  const select = () => onTap?.(card.id);
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select();
    }
  };
  return (
    <section
      className="mv-card"
      data-kind={card.kind}
      data-accent={card.accent}
      data-mlevel={level}
      data-ml-card={skin}
      data-card-id={card.id}
      style={{ gridColumn: `span ${span}`, ...cardCssVars(card), ...vars }}
      {...(preview
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `Edit the ${title} card`,
            onClick: select,
            onKeyDown: key,
          }
        : { 'aria-label': title })}
    >
      <header className="mv-card-h">
        <Glyph size={16} aria-hidden />
        <h2>{title}</h2>
      </header>
      <div className="mv-card-b" inert={preview}>
        <Guard>{children}</Guard>
      </div>
    </section>
  );
}
