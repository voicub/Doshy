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
import { STYLE_PRESETS, presetOf } from '@/features/mobile/domain/mobile-tabs.utils';
import MobileSlider from './mobile-slider';
import MonoLabel from '@/core/components/ui/mono-label';

type Patch = Partial<Pick<MobileDashboard, 'style' | 'motion'>>;

/** What the sliders do, drawn with the same custom properties the viewer reads (`cssVarsOf`), so the sample and the phone agree. */
function Sample({ style }: { style: MobileStyle }) {
  return (
    <div
      className="mc-sample"
      style={cssVarsOf(style) as CSSProperties}
      data-glass={style.glass}
      data-glow={style.glow}
      aria-hidden
    >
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
 * The look of the whole dashboard: four presets, the four spacing sliders (page padding, gap between cards, corner roundness, padding inside cards), frosted glass, glow, and
 * the most motion the viewer may use. A slider moves the saved style at once; the phone preview follows it live.
 */
export default function MobileStylePane({
  style,
  motion,
  onChange,
}: {
  style: MobileStyle;
  motion: MobileDashboard['motion'];
  onChange: (p: Patch) => void;
}) {
  const set = (patch: Partial<MobileStyle>) => onChange({ style: { ...style, ...patch } });
  const preset = presetOf(style);
  return (
    <div className="mc-settings">
      <div className="mc-size" role="radiogroup" aria-label="Look">
        <MonoLabel>Look</MonoLabel>
        <div className="mc-presets">
          {STYLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              className="mc-preset"
              onClick={() => onChange({ style: p.style })}
            >
              <Sample style={p.style} />
              <b>{p.label}</b>
              <small>{p.hint}</small>
            </button>
          ))}
        </div>
        <small className="field-note">
          {preset ? '' : 'Custom: you changed one of the settings below.'}
        </small>
      </div>
      <MobileSlider
        label="Page padding"
        value={style.padding}
        min={0}
        max={STYLE_LIMITS.padding}
        onChange={(padding) => set({ padding })}
      />
      <MobileSlider
        label="Space between cards"
        value={style.gap}
        min={0}
        max={STYLE_LIMITS.gap}
        onChange={(gap) => set({ gap })}
      />
      <MobileSlider
        label="Rounded corners"
        value={style.radius}
        min={0}
        max={STYLE_LIMITS.radius}
        onChange={(radius) => set({ radius })}
      />
      <MobileSlider
        label="Padding inside cards"
        value={style.cardPad}
        min={0}
        max={STYLE_LIMITS.cardPad}
        onChange={(cardPad) => set({ cardPad })}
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
        disabled={preset === 'balanced' && motion === 'full'}
        onClick={() => onChange({ style: DEFAULT_STYLE, motion: 'full' })}
      >
        <ArrowCounterClockwiseIcon size={14} aria-hidden />
        Back to the standard look
      </button>
    </div>
  );
}
