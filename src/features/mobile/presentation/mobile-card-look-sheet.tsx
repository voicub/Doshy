'use client';
import { PaintBrushBroadIcon } from '@phosphor-icons/react';
import { useMemo, type ReactNode } from 'react';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';
import { DEFAULT_STYLE, type MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { CardLook, CardStyle } from '@/features/mobile/domain/mobile-look.model';
import { setCardLook } from '@/features/mobile/domain/mobile-look-edit.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import MobileChoice, { type Choice } from './mobile-choice';
import { CARD_STYLE_CHOICES } from './mobile-look-card';
import MobileColorField from './mobile-color-field';
import MobileSlider from './mobile-slider';
import MonoLabel from '@/core/components/ui/mono-label';

const SAME = 'same';
const STYLES: readonly Choice<CardStyle | typeof SAME>[] = [
  { value: SAME, label: 'Same as the dashboard', hint: 'Use the style of every other card.' },
  ...CARD_STYLE_CHOICES,
];

/** One "Own ..." switch: on starts from the dashboard's value, off removes the override (the card follows the dashboard again). */
function Own({
  label,
  own,
  onToggle,
  children,
}: {
  label: string;
  own: boolean;
  onToggle: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <>
      <label className="mc-check">
        <input type="checkbox" checked={own} onChange={(e) => onToggle(e.target.checked)} />
        <span>{label}</span>
      </label>
      {own && children}
    </>
  );
}

/**
 * One card's own look on top of the dashboard's: card style, brightness, accent colour, glow and corner roundness, each with a plain "same as the dashboard" way back.
 * "Use this look on every card of this tab" copies it to the card's neighbours. The dashboard's own values (the starting point of each override) come from the open draft.
 */
export default function MobileCardLookSheet({
  card,
  onChange,
  onApplyToTab,
}: {
  card: MobileCard;
  onChange: (next: MobileCard) => void;
  /** copy this card's look to every card of its tab */
  onApplyToTab?: () => void;
}) {
  const dashboard = useMobile((s) => s.current);
  const base = useMemo(
    () => resolveLook(dashboard?.look, null, 'high', dashboard?.style ?? DEFAULT_STYLE),
    [dashboard?.look, dashboard?.style],
  );
  const own = card.look;
  const set = (patch: Partial<Record<keyof CardLook, unknown>>) => {
    const look = setCardLook(own, patch);
    const { look: _old, ...rest } = card;
    onChange(look ? { ...rest, look } : rest);
  };
  return (
    <div className="mc-settings ml-cardlook">
      <MonoLabel>Style of this card</MonoLabel>
      <MobileChoice
        label="Card style"
        value={own?.style ?? SAME}
        choices={STYLES}
        onChange={(v) => set({ style: v === SAME ? undefined : v })}
      />
      <Own
        label="Own brightness"
        own={own?.tint !== undefined}
        onToggle={(on) => set({ tint: on ? base.card.tint : undefined })}
      >
        <MobileSlider
          label="Brightness"
          unit="%"
          value={own?.tint ?? base.card.tint}
          min={0}
          max={100}
          onChange={(tint) => set({ tint })}
        />
      </Own>
      <Own
        label="Own accent colour"
        own={own?.accent !== undefined}
        onToggle={(on) => set({ accent: on ? base.palette.accent : undefined })}
      >
        <MobileColorField
          label="Accent colour"
          value={own?.accent ?? base.palette.accent}
          note="If this colour is hard to read on the card, it is nudged until it is."
          onChange={(accent) => set({ accent })}
        />
      </Own>
      <Own
        label="Own glow"
        own={own?.glow !== undefined}
        onToggle={(on) => set({ glow: on ? base.fx.glow : undefined })}
      >
        <MobileSlider
          label="Glow"
          unit="%"
          value={own?.glow ?? base.fx.glow}
          min={0}
          max={100}
          onChange={(glow) => set({ glow })}
        />
      </Own>
      <Own
        label="Own corner roundness"
        own={own?.radius !== undefined}
        onToggle={(on) => set({ radius: on ? base.shape.radius : undefined })}
      >
        <MobileSlider
          label="Rounded corners"
          value={own?.radius ?? base.shape.radius}
          min={0}
          max={40}
          onChange={(radius) => set({ radius })}
        />
      </Own>
      <div className="ml-actions">
        <button
          type="button"
          className="btn"
          disabled={!own}
          onClick={() =>
            set({
              style: undefined,
              tint: undefined,
              accent: undefined,
              glow: undefined,
              radius: undefined,
            })
          }
        >
          Back to the dashboard look
        </button>
        {onApplyToTab && (
          <button type="button" className="btn" onClick={onApplyToTab}>
            <PaintBrushBroadIcon size={14} aria-hidden />
            Use this look on every card of this tab
          </button>
        )}
      </div>
    </div>
  );
}
