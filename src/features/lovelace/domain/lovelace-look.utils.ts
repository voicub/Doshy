import {
  cleanLook,
  lookAttrs,
  lookCssVars,
  resolveLook,
  type LookTier,
  type LookPresetId,
  type MobileLook,
  type ResolvedLook,
} from '@/features/lovelace/domain/look.adapter';
import { isRecord } from '@/core/utils/guards.utils';
import type { PerformanceMode, ThemeMode } from '@/features/lovelace/domain/lovelace-config.model';

// The Look of a card: the card's `look:` (or the integration's global default, or Atelier) resolved for the Home Assistant theme and the performance tier, as the CSS custom
// properties and attributes the card stylesheet reads. The Look engine itself (presets, palette, contrast repair) is the one the mobile dashboards use, reached through look.adapter.ts.

export type LookEnv = {
  /** the Home Assistant theme is dark */ dark: boolean;
  reducedMotion: boolean;
  /** a small or slow device: fewer effects in `auto` */ lowPower?: boolean;
};

/** `auto`: Eco under reduced motion, a lighter tier on a low power device, else full. `eco` and `full` are what they say. */
export function perfTier(mode: PerformanceMode | undefined, env: LookEnv): LookTier {
  if (mode === 'eco') return 'eco';
  if (mode === 'full') return 'high';
  if (env.reducedMotion) return 'eco';
  return env.lowPower ? 'medium' : 'high';
}
/** Animations run only at full tier: Eco and reduced motion draw everything still. */
export const animated = (tier: LookTier): boolean => tier === 'high' || tier === 'ultra';

/** The look a card has when neither the card nor the integration chose one: Atelier (warm ink, parchment, brass). Mobile dashboards keep Aurora as their default. */
export const CARD_DEFAULT_PRESET: LookPresetId = 'atelier';

const SECTIONS = ['palette', 'background', 'card', 'shape', 'type', 'fx', 'icons'] as const;

/** Two looks as one: `own` over `base`, section by section (a card sets `card.style`, the global default sets the palette: both count). */
export function mergeLooks(base: unknown, own: unknown): MobileLook | undefined {
  const b = cleanLook(base);
  const o = cleanLook(own);
  if (!b) return o;
  if (!o) return b;
  const rawOwn = own as Record<string, unknown>;
  const out: Record<string, unknown> = { ...b, preset: rawOwn.preset ? o.preset : b.preset };
  for (const s of SECTIONS) {
    const merged = { ...(b[s] as object | undefined), ...(o[s] as object | undefined) };
    if (Object.keys(merged).length) out[s] = merged;
  }
  return out as MobileLook;
}

export type CardLook = {
  look: ResolvedLook;
  tier: LookTier;
  /** the custom properties as `--ml-x:v;...`, for the host's `style` attribute */ css: string;
  attrs: Record<string, string>;
};

/** Home Assistant's own colours stand in for the palette of the `classic` look (the look that follows the theme instead of its own colours). */
const HA_THEME: Record<string, string> = {
  '--ml-bg1': 'var(--card-background-color, #1c1c1c)',
  '--ml-bg2': 'var(--card-background-color, #1c1c1c)',
  '--ml-bg3': 'var(--secondary-background-color, #282828)',
  '--ml-bg1-rgb': 'var(--rgb-card-background-color, 28 28 28)',
  '--ml-bg2-rgb': 'var(--rgb-card-background-color, 28 28 28)',
  '--ml-bg3-rgb': 'var(--rgb-card-background-color, 28 28 28)',
  '--ml-accent': 'var(--primary-color, #03a9f4)',
  '--ml-accent-rgb': 'var(--rgb-primary-color, 3 169 244)',
  '--ml-accent2': 'var(--accent-color, #ff9800)',
  '--ml-accent2-rgb': 'var(--rgb-accent-color, 255 152 0)',
  '--ml-text': 'var(--primary-text-color, #e1e1e1)',
  '--ml-text-rgb': 'var(--rgb-primary-text-color, 225 225 225)',
  '--ml-ink': 'var(--text-primary-color, #fff)',
  '--ml-ink-rgb': 'var(--rgb-text-primary-color, 255 255 255)',
};

export function cardLook(
  config: { look?: unknown; theme?: ThemeMode; performance?: PerformanceMode },
  env: LookEnv,
  globalLook?: unknown,
): CardLook {
  const dark = config.theme === 'dark' ? true : config.theme === 'light' ? false : env.dark;
  const tier = perfTier(config.performance, env);
  // the global default sits under the card's own look; without one (or without a preset in it) the base is Atelier, so a card that sets only `card.style` stays Atelier
  const base = cleanLook({
    preset: CARD_DEFAULT_PRESET,
    ...(isRecord(globalLook) ? globalLook : {}),
  });
  const look = resolveLook(mergeLooks(base, config.look), !dark, tier);
  const vars = { ...lookCssVars(look), ...(look.inheritTheme ? HA_THEME : {}) };
  const css = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return {
    look,
    tier,
    css,
    attrs: { ...lookAttrs(look), 'data-dc-anim': animated(tier) ? '1' : '0' },
  };
}
