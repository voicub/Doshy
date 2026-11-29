'use client';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import type { CSSProperties } from 'react';
import {
  DEFAULT_STYLE,
  STYLE_LIMITS,
  cssVarsOf,
  type MobileDashboard,
  type MobileStyle,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { GLOW_CHOICES, MOTION_CHOICES } from '@/features/mobile/domain/mobile-config-choices.utils';
import type { MobileLook } from '@/features/mobile/domain/mobile-look.model';
import { STYLE_PRESETS } from '@/features/mobile/domain/mobile-tabs.utils';
import MobileSlider from './mobile-slider';
import MonoLabel from '@/core/components/ui/mono-label';

type Patch = Partial<Pick<MobileDashboard, 'style' | 'motion'>>;
type Spacing = Pick<MobileStyle, 'padding' | 'gap' | 'cardPad'>;

/** The spacing presets: only the three spacing numbers (corners, glass and glow belong to the Look now). */
const SPACING: readonly { id: string; label: string; hint: string; spacing: Spacing }[] =
  STYLE_PRESETS.filter((p) => p.id !== 'neon').map((p) => ({
    id: p.id,
    label: p.label,
    hint:
      p.id === 'airy'
        ? 'Roomy, with space all round.'
        : p.id === 'dense'
          ? 'More on screen, small gaps.'
          : 'The standard spacing.',
    spacing: { padding: p.style.padding, gap: p.style.gap, cardPad: p.style.cardPad },
  }));
const DEFAULT_SPACING: Spacing = {
  padding: DEFAULT_STYLE.padding,
  gap: DEFAULT_STYLE.gap,
  cardPad: DEFAULT_STYLE.cardPad,
};
const same = (a: Spacing, b: Spacing) =>
  a.padding === b.padding && a.gap === b.gap && a.cardPad === b.cardPad;

/** What the sliders do, drawn with the same custom properties the viewer reads (`cssVarsOf`), so the sample and the phone agree. */
function Sample({ style }: { style: MobileStyle }) {
  return (
    <div className="mc-sample" style={cssVarsOf(style) as CSSProperties} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="mc-sample-card">
          <b />
          <i />
        </div>
      ))}
    </div>
  );
}

/**
 * Spacing and motion: three spacing presets, the sliders for the page padding (the space between the cards and the screen edge: the preview outlines it while you
 * drag), the gap between cards and the padding inside cards, and the most motion the viewer may use. Corners, glass and glow live in the Look tab; only Classic still
 * reads the old glass and glow switches, so only then are they shown here. A slider moves the saved style at once; the phone preview follows it live.
 */
export default function MobileStylePane({
  style,
  motion,
  look,
  onChange,
  onGuide,
}: {
  style: MobileStyle;
  motion: MobileDashboard['motion'];
  look: MobileLook | undefined;
  onChange: (p: Patch) => void;
  /** a page padding slider is being used (true) or let go (false): the editor shows the margin guide meanwhile */
  onGuide?: (on: boolean) => void;
}) {
  const set = (patch: Partial<MobileStyle>) => onChange({ style: { ...style, ...patch } });
  const classic = look?.preset === 'classic';
  const preset = SPACING.find((p) => same(p.spacing, style))?.id ?? null;
  return (
    <div className="mc-settings">
      <div className="mc-size" role="radiogroup" aria-label="Spacing">
        <MonoLabel>Spacing</MonoLabel>
        <div className="mc-presets">
          {SPACING.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              className="mc-preset"
              onClick={() => set(p.spacing)}
            >
              <Sample style={{ ...style, ...p.spacing }} />
              <b>{p.label}</b>
              <small>{p.hint}</small>
            </button>
          ))}
        </div>
        <small className="field-note">
          {preset ? '' : 'Custom: you changed one of the sliders below.'}
        </small>
      </div>
      <MobileSlider
        label="Page padding (space around the whole page)"
        value={style.padding}
        min={0}
        max={STYLE_LIMITS.padding}
        onChange={(padding) => set({ padding })}
        onActive={onGuide}
      />
      <MobileSlider
        label="Space between cards"
        value={style.gap}
        min={0}
        max={STYLE_LIMITS.gap}
        onChange={(gap) => set({ gap })}
      />
      <MobileSlider
        label="Padding inside cards"
        value={style.cardPad}
        min={0}
        max={STYLE_LIMITS.cardPad}
        onChange={(cardPad) => set({ cardPad })}
      />
      {classic ? (
        <>
          <MobileSlider
            label="Rounded corners"
            value={style.radius}
            min={0}
            max={STYLE_LIMITS.radius}
            onChange={(radius) => set({ radius })}
          />
          <label className="mc-check">
            <input
              type="checkbox"
              checked={style.glass}
              onChange={(e) => set({ glass: e.target.checked })}
            />
            <span>Frosted glass cards</span>
          </label>
          <div className="mc-size" role="radiogroup" aria-label="Glow">
            <MonoLabel>Glow around cards</MonoLabel>
            <div className="mc-seg">
              {GLOW_CHOICES.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={style.glow === o.value}
                  title={o.hint}
                  onClick={() => set({ glow: o.value })}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <small className="field-note">
              {GLOW_CHOICES.find((o) => o.value === style.glow)?.hint}
            </small>
          </div>
        </>
      ) : (
        <small className="field-note">
          Rounded corners, glass and glow are part of the Look now: open the Look tab.
        </small>
      )}
      <div className="mc-size" role="radiogroup" aria-label="Motion">
        <MonoLabel>Motion</MonoLabel>
        <div className="mc-seg">
          {MOTION_CHOICES.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={motion === o.value}
              title={o.hint}
              onClick={() => onChange({ motion: o.value })}
            >
              {o.label}
            </button>
          ))}
        </div>
        <small className="field-note">{MOTION_CHOICES.find((o) => o.value === motion)?.hint}</small>
      </div>
      <button
        type="button"
        className="btn mc-add"
        disabled={same(DEFAULT_STYLE, style) && motion === 'full'}
        onClick={() => onChange({ style: { ...style, ...DEFAULT_SPACING }, motion: 'full' })}
      >
        <ArrowCounterClockwiseIcon size={14} aria-hidden />
        Back to the standard spacing
      </button>
    </div>
  );
}
