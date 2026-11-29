'use client';
import {
  LOOK_FIELDS,
  type CardStyle,
  type Corners,
} from '@/features/mobile/domain/mobile-look.model';
import type { MobileStyle } from '@/features/mobile/domain/mobile-dashboard.model';
import { useAppScheme } from '@/features/mobile/application/use-app-scheme';
import type { LookCtl } from '@/features/mobile/application/use-look-ctl';
import MobileChoice, { type Choice } from './mobile-choice';
import MobileLookMini from './mobile-look-mini';
import MobileSlider from './mobile-slider';

export const CARD_STYLE_CHOICES: readonly { value: CardStyle; label: string; hint: string }[] = [
  { value: 'glass', label: 'Glass', hint: 'Frosted glass with a soft edge of light.' },
  { value: 'neon', label: 'Neon', hint: 'A glowing outline in the accent colour.' },
  { value: 'solid', label: 'Solid', hint: 'Plain solid cards.' },
  { value: 'outline', label: 'Outline', hint: 'Just a thin line, no fill.' },
  { value: 'neumorph', label: 'Soft', hint: 'Soft cards that look pressed out of the page.' },
  { value: 'brutal', label: 'Bold', hint: 'Hard borders and hard shadows.' },
  { value: 'paper', label: 'Paper', hint: 'Light paper cards with a gentle shadow.' },
  { value: 'holo', label: 'Holo', hint: 'A rainbow-like shimmering edge.' },
];
const CORNER_CHOICES: readonly Choice<Corners>[] = [
  { value: 'round', label: 'Round', hint: 'Classic round corners.' },
  { value: 'squircle', label: 'Smooth', hint: 'Smoother, Apple-like corners.' },
  { value: 'cut', label: 'Cut', hint: 'Angled corners, like a HUD.' },
  { value: 'pill', label: 'Pill', hint: 'Very round, capsule shaped.' },
];

const range = (
  f: { t: string; lo?: number; hi?: number },
  lo: number,
  hi: number,
): [number, number] => (f.t === 'num' ? [f.lo ?? lo, f.hi ?? hi] : [lo, hi]);

/** Card style as picture tiles drawn in the colours of the look, then blur, border, shadow and how strongly the card surface is lifted from the page. */
export function MobileLookCards({ ctl, style }: { ctl: LookCtl; style: MobileStyle }) {
  const light = useAppScheme();
  const c = ctl.spec.card;
  const F = LOOK_FIELDS.card;
  const [bl, bh] = range(F.blur, 0, 40);
  const [dl, dh] = range(F.border, 0, 4);
  const choices: Choice<CardStyle>[] = CARD_STYLE_CHOICES.map((s) => ({
    ...s,
    art: <MobileLookMini look={ctl.look} light={light} style={style} card={s.value} only />,
  }));
  return (
    <div className="mc-settings">
      <MobileChoice
        label="Card style"
        value={c.style}
        choices={choices}
        onChange={(s) => ctl.part('card', { style: s })}
      />
      <MobileSlider
        label="Frosted blur"
        value={c.blur}
        min={bl}
        max={bh}
        onChange={(blur) => ctl.part('card', { blur })}
      />
      <MobileSlider
        label="Border thickness"
        value={c.border}
        min={dl}
        max={dh}
        onChange={(border) => ctl.part('card', { border })}
      />
      <MobileSlider
        label="Shadow"
        unit="%"
        value={c.shadow}
        min={0}
        max={100}
        onChange={(shadow) => ctl.part('card', { shadow })}
      />
      <MobileSlider
        label="Card brightness"
        unit="%"
        value={c.tint}
        min={0}
        max={100}
        onChange={(tint) => ctl.part('card', { tint })}
      />
      <small className="field-note">
        Blur only shows on devices that can afford it. An Eco screen draws cards without blur.
      </small>
    </div>
  );
}

/** Corner roundness and the corner shape. */
export function MobileLookShape({ ctl }: { ctl: LookCtl }) {
  const s = ctl.spec.shape;
  const [lo, hi] = range(LOOK_FIELDS.shape.radius, 0, 40);
  return (
    <div className="mc-settings">
      <MobileSlider
        label="Rounded corners"
        value={s.radius}
        min={lo}
        max={hi}
        onChange={(radius) => ctl.part('shape', { radius })}
      />
      <MobileChoice
        label="Corner shape"
        value={s.corners}
        choices={CORNER_CHOICES}
        onChange={(corners) => ctl.part('shape', { corners })}
      />
    </div>
  );
}
