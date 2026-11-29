'use client';
import type { FontFamily, IconStyle, Numerals } from '@/features/mobile/domain/mobile-look.model';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import MobileChoice, { type Choice } from './mobile-choice';
import MobileSlider from './mobile-slider';

const FONT_CHOICES: readonly Choice<FontFamily>[] = [
  { value: 'system', label: 'Standard', hint: "Your device's own font." },
  { value: 'geist', label: 'Modern', hint: 'Clean and modern.' },
  { value: 'rounded', label: 'Soft', hint: 'Friendly rounded letters.' },
  { value: 'serif', label: 'Classic', hint: 'Elegant letters with feet.' },
  { value: 'condensed', label: 'Narrow', hint: 'Tall and narrow, fits more in a card.' },
  { value: 'mono', label: 'Code', hint: 'Fixed width letters, like a terminal.' },
];
const NUMERAL_CHOICES: readonly Choice<Numerals>[] = [
  { value: 'normal', label: 'Normal', hint: 'The font as it is.' },
  {
    value: 'tabular',
    label: 'Even',
    hint: 'Every digit the same width, so changing numbers do not jiggle.',
  },
  { value: 'mono', label: 'Code', hint: 'Numbers in a fixed width font.' },
];
const ICON_CHOICES: readonly Choice<IconStyle>[] = [
  { value: 'duotone', label: 'Two tone', hint: 'Icons with a soft second colour.' },
  { value: 'bold', label: 'Bold', hint: 'Thick lines.' },
  { value: 'light', label: 'Thin', hint: 'Thin, light lines.' },
  { value: 'fill', label: 'Filled', hint: 'Solid filled icons.' },
];

/** Letter style, size, weight and the look of numbers. */
export function MobileLookType({ ctl }: { ctl: LookCtl }) {
  const t = ctl.spec.type;
  return (
    <div className="mc-settings">
      <MobileChoice
        label="Font"
        value={t.family}
        choices={FONT_CHOICES}
        onChange={(family) => ctl.part('type', { family })}
      />
      <MobileSlider
        label="Text size"
        unit="%"
        value={Math.round(t.scale * 100)}
        min={85}
        max={125}
        onChange={(v) => ctl.part('type', { scale: v / 100 })}
      />
      <MobileSlider
        label="Text weight"
        unit=""
        value={t.weight}
        min={400}
        max={800}
        step={50}
        onChange={(weight) => ctl.part('type', { weight })}
      />
      <MobileChoice
        label="Numbers"
        value={t.numerals}
        choices={NUMERAL_CHOICES}
        onChange={(numerals) => ctl.part('type', { numerals })}
      />
    </div>
  );
}

const Check = ({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) => (
  <label className="mc-check" title={hint}>
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
    <span>{label}</span>
  </label>
);

/** Glow, film grain, scanlines, tilt on scroll and the light that follows the pointer, plus the icon style and size. */
export function MobileLookEffects({ ctl }: { ctl: LookCtl }) {
  const fx = ctl.spec.fx;
  const ic = ctl.spec.icons;
  return (
    <div className="mc-settings">
      <MobileSlider
        label="Glow"
        unit="%"
        value={fx.glow}
        min={0}
        max={100}
        onChange={(glow) => ctl.part('fx', { glow })}
      />
      <MobileSlider
        label="Film grain"
        unit="%"
        value={fx.grain}
        min={0}
        max={100}
        onChange={(grain) => ctl.part('fx', { grain })}
      />
      <Check
        label="Scanlines"
        hint="Faint horizontal lines, like an old monitor."
        on={fx.scanlines}
        onChange={(scanlines) => ctl.part('fx', { scanlines })}
      />
      <Check
        label="Gentle tilt while scrolling"
        hint="The background moves a little slower than the cards."
        on={fx.parallax}
        onChange={(parallax) => ctl.part('fx', { parallax })}
      />
      <Check
        label="Light that follows the pointer"
        hint="On a computer, the cards glow where the mouse is."
        on={fx.cursorLight}
        onChange={(cursorLight) => ctl.part('fx', { cursorLight })}
      />
      <small className="field-note">
        An Eco or Light screen skips grain, tilt and the pointer light by itself.
      </small>
      <MobileChoice
        label="Icons"
        value={ic.style}
        choices={ICON_CHOICES}
        onChange={(style) => ctl.part('icons', { style })}
      />
      <MobileSlider
        label="Icon size"
        unit="%"
        value={Math.round(ic.size * 100)}
        min={80}
        max={140}
        step={5}
        onChange={(v) => ctl.part('icons', { size: v / 100 })}
      />
    </div>
  );
}
