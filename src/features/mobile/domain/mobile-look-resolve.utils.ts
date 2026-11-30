import { luminance, toHex } from '@/core/lib/theme-color.utils';
import type { MobileStyle } from './mobile-dashboard.model';
import type {
  CardLook,
  LookPalette,
  LookPresetId,
  LookSection,
  LookSpec,
  MobileLook,
} from './mobile-look.model';
import {
  adaptPalette,
  cardAlpha,
  ensureContrast,
  rgbOf,
  surfaces,
} from './mobile-look-contrast.utils';
import { lookPreset } from './mobile-look-presets.utils';

/**
 * From a stored look (or none) to everything the viewer draws: the preset, the person's overrides on top, the app theme's light or dark, and the device's quality tier.
 * A dashboard with no `look` resolves to the default preset (Aurora), which is how saved dashboards are modernised without being edited. Pure.
 */

/** The quality tiers of src/core/lib/quality.store.ts (the same names; this module stays free of the store). */
export type LookTier = 'eco' | 'low' | 'medium' | 'high' | 'ultra';

export type ResolvedLook = LookSpec & {
  preset: LookPresetId;
  label: string;
  /** the palette is a light one (after adapting to the app theme) */ light: boolean;
  /** `classic`: the colours are the app theme's own, the viewer maps `--ml-*` to its tokens */ inheritTheme: boolean;
  /** resource id of the photo background, null when none is set */ photo: string | null;
  /** Eco/Light tier: no animation, no blur, no grain, no pointer effects */ lite: boolean;
  tier: LookTier;
};

/** What a dashboard with no Style settings looks like: the same numbers as `DEFAULT_STYLE` (mobile-dashboard.model.ts, held equal by a test), copied so the Look engine does not import the whole dashboard model. */
export const DEFAULT_LOOK_STYLE: Pick<MobileStyle, 'radius' | 'glass' | 'glow'> = { radius: 16, glass: false, glow: 0 };

const over = <T extends object>(base: T, part: Partial<T> | undefined): T => {
  const out = { ...base };
  if (part)
    for (const k of Object.keys(part) as (keyof T)[])
      if (part[k] !== undefined) out[k] = part[k] as T[keyof T];
  return out;
};

const isLightPalette = (p: LookPalette): boolean => luminance(rgbOf(p.bg2)) > 0.35;

/**
 * `look` may be undefined (an old dashboard). `light` = the app theme is a light one (true/false), or null for the preset as designed. `style` = the dashboard's
 * older Style settings: its radius still counts when a person changed it and the look sets none, and Classic keeps its glass and glow.
 */
export function resolveLook(
  look: MobileLook | undefined,
  light: boolean | null = null,
  tier: LookTier = 'high',
  style: Pick<MobileStyle, 'radius' | 'glass' | 'glow'> = DEFAULT_LOOK_STYLE,
): ResolvedLook {
  const preset = lookPreset(look?.preset);
  const inheritTheme = preset.id === 'classic';
  const s = preset.spec;
  const part = <K extends LookSection>(k: K): Partial<LookSpec[K]> | undefined =>
    look?.[k] as Partial<LookSpec[K]> | undefined;

  let card = over(s.card, part('card'));
  let shape = over(s.shape, part('shape'));
  let fx = over(s.fx, part('fx'));
  if (inheritTheme) {
    card = over(card, {
      style: style.glass ? 'glass' : 'solid',
      blur: style.glass ? 18 : 0,
      ...part('card'),
    });
    fx = over(fx, { glow: style.glow * 35, ...part('fx') });
  }
  if (look?.shape?.radius === undefined && style.radius !== DEFAULT_LOOK_STYLE.radius)
    shape = { ...shape, radius: style.radius };

  let palette = over(s.palette, part('palette'));
  // a card with a strong light veil (paper, brutal) only works on a light page: such a look keeps its own colours
  const alpha = cardAlpha(card.style, card.tint);
  if (
    !inheritTheme &&
    preset.adapt &&
    light !== null &&
    light !== isLightPalette(palette) &&
    alpha < 0.3
  )
    palette = adaptPalette(palette, light, alpha);

  let background = over(s.background, part('background'));
  const lite = tier === 'eco' || tier === 'low';
  if (lite) {
    background = { ...background, speed: 0 };
    card = { ...card, blur: 0 };
    fx = { ...fx, grain: 0, parallax: false, cursorLight: false, glow: Math.round(fx.glow / 2) };
  } else if (tier === 'medium') {
    background = { ...background, speed: Math.min(background.speed, 35) };
    card = { ...card, blur: Math.min(card.blur, 16) };
    fx = { ...fx, parallax: false };
  }
  const photo = look?.photo?.id ?? null;
  if (background.kind === 'photo' && !photo) background = { ...background, kind: 'gradient' };

  return {
    preset: preset.id,
    label: preset.label,
    palette,
    background,
    card,
    shape,
    type: over(s.type, part('type')),
    fx,
    icons: over(s.icons, part('icons')),
    nav: over(s.nav, part('nav')),
    hero: over(s.hero, part('hero')),
    light: isLightPalette(palette),
    inheritTheme,
    photo,
    lite,
    tier,
  };
}

/** A card's override applied on the resolved look: the card style, tint, glow, radius, and an accent nudged until it reads on that card (AA). */
export type ResolvedCardLook = {
  style: LookSpec['card']['style'];
  alpha: number;
  glow: number;
  radius: number;
  /** `#rrggbb`, undefined = the look's accent */ accent?: string;
};

export function resolveCardLook(look: ResolvedLook, card: CardLook | undefined): ResolvedCardLook {
  const style = card?.style ?? look.card.style;
  const alpha = cardAlpha(style, card?.tint ?? look.card.tint);
  let accent: string | undefined;
  if (card?.accent) {
    const { card: surf, page } = surfaces(look.palette, alpha);
    accent = toHex(ensureContrast(rgbOf(card.accent), [...surf, ...page], 4.5));
  }
  return {
    style,
    alpha,
    glow: card?.glow ?? look.fx.glow,
    radius: card?.radius ?? look.shape.radius,
    ...(accent ? { accent } : {}),
  };
}
