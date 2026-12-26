import {
  cleanLook,
  lookAttrs,
  lookCssVars,
  resolveLook,
  type LookTier,
  type MobileLook,
  type ResolvedLook,
} from '@/features/lovelace/domain/look.adapter';
import { isRecord } from '@/core/utils/guards.utils';
import {
  HA_LOOK,
  HA_LOOK_LABEL,
  haDefaults,
  haHexPalette,
  haPalette,
  haTriples,
  haVars,
  type HaColors,
} from '@/features/lovelace/domain/lovelace-ha-look.utils';
import type { PerformanceMode, ThemeMode } from '@/features/lovelace/domain/lovelace-config.model';

// The Look of a card: the card's `look:` (or the integration's global default, or `ha`, Follow Home Assistant) resolved for the Home Assistant theme and the performance tier, as the CSS custom
// properties and attributes the card stylesheet reads. The Look engine itself (presets, palette, contrast repair) is the one the mobile dashboards use, reached through look.adapter.ts.

export type LookEnv = {
  /** the Home Assistant theme is dark */ dark: boolean;
  reducedMotion: boolean;
  /** a small or slow device: fewer effects in `auto` */ lowPower?: boolean;
  /** asks the browser for the Home Assistant theme's colours (read by the `ha` look and `classic` only); without it the default dark or light theme stands in */ ha?: () => HaColors;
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
  /** the look's id: `ha` (follow Home Assistant) or a preset */ preset: string;
  tier: LookTier;
  /** the custom properties as `--ml-x:v;...`, for the host's `style` attribute */ css: string;
  attrs: Record<string, string>;
};

/** Home Assistant's own colours stand in for the palette of the `classic` look (the look that follows the theme instead of its own colours). Their `r g b` triples come from the resolved theme (`haTriples`). */
const HA_THEME: Record<string, string> = {
  '--ml-bg1': 'var(--card-background-color, #1c1c1c)',
  '--ml-bg2': 'var(--card-background-color, #1c1c1c)',
  '--ml-bg3': 'var(--secondary-background-color, #282828)',
  '--ml-accent': 'var(--primary-color, #03a9f4)',
  '--ml-accent2': 'var(--accent-color, #ff9800)',
  '--ml-text': 'var(--primary-text-color, #e1e1e1)',
  '--ml-ink': 'var(--text-primary-color, #fff)',
};

/** A look written as a bare preset id (`look: ha`) is the same as `{ preset: ha }`. */
const asLook = (look: unknown): unknown => (typeof look === 'string' ? { preset: look } : look);

/** `ha` is not an engine preset: it runs on `classic` (which already takes the theme's colours) and this module lays Home Assistant's variables over it. */
function split(look: unknown): { look: unknown; ha: boolean } {
  const l = asLook(look);
  return isRecord(l) && l.preset === HA_LOOK
    ? { look: { ...l, preset: 'classic' }, ha: true }
    : { look: l, ha: false };
}

const text = (v: unknown): v is string => typeof v === 'string' && v !== '';

export function cardLook(
  config: { look?: unknown; theme?: ThemeMode; performance?: PerformanceMode },
  env: LookEnv,
  globalLook?: unknown,
): CardLook {
  const dark = config.theme === 'dark' ? true : config.theme === 'light' ? false : env.dark;
  const forced = config.theme === 'dark' || config.theme === 'light';
  const tier = perfTier(config.performance, env);
  // the global default sits under the card's own look; without one (or without a preset in it) the base is Follow Home Assistant, so a card that sets only `card.style` follows it too
  const g = split(globalLook);
  const gRec = isRecord(g.look) ? g.look : {};
  const baseHa = text(gRec.preset) ? g.ha : true;
  const base = cleanLook({ ...gRec, preset: baseHa ? 'classic' : gRec.preset });
  const own = split(config.look);
  const ha = isRecord(own.look) && text(own.look.preset) ? own.ha : baseHa;
  const merged = mergeLooks(base, own.look);
  const look = resolveLook(merged, !dark, tier);
  const vars: Record<string, string> = lookCssVars(look);
  const attrs: Record<string, string> = {
    ...lookAttrs(look),
    'data-dc-anim': animated(tier) ? '1' : '0',
  };
  let shown: ResolvedLook = look;
  let preset: string = look.preset;
  if (look.inheritTheme) {
    const pal = haPalette(forced || !env.ha ? haDefaults(dark) : env.ha(), merged?.palette);
    Object.assign(vars, HA_THEME, haTriples(pal));
    if (ha) {
      const ours = haVars(pal, !forced, dark);
      // what the person set on the look itself (radius, font, card style) wins over the theme
      if (merged?.shape?.radius !== undefined || merged?.shape?.corners) delete ours['--ml-radius'];
      if (merged?.type?.family) delete ours['--ml-font'];
      if (merged?.type?.family || merged?.type?.numerals) delete ours['--ml-num-font'];
      if (merged?.type?.weight !== undefined) delete ours['--ml-weight'];
      if (merged?.card?.style) delete ours['--ml-card-a'];
      Object.assign(vars, ours);
      attrs['data-look'] = HA_LOOK;
      attrs['data-ml-scheme'] = dark ? 'dark' : 'light';
      attrs['data-ml-card'] = merged?.card?.style ?? HA_LOOK;
      shown = { ...look, label: HA_LOOK_LABEL, palette: { ...look.palette, ...haHexPalette(pal) } };
      preset = HA_LOOK;
    }
  }
  const css = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return { look: shown, preset, tier, css, attrs };
}
