// The ONE place the native Lovelace cards touch the mobile feature: the Look engine (presets, resolve, contrast, css variables) and the light orb and dial maths.
// Everything else in src/features/lovelace imports from here (test/features/lovelace/domain/look.adapter.test.ts fails when a file reaches into mobile directly), so
// when the mobile dashboards are removed only this file changes: move the look files into the lovelace feature and point these exports at them.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { lightRgb, type Rgb } from '@/features/mobile/domain/mobile-orb.utils';

export {
  BACKGROUND_KINDS,
  CARD_STYLES,
  CORNERS,
  FONT_FAMILIES,
  ICON_STYLES,
  LOOK_FIELDS,
  LOOK_PRESET_IDS,
  NUMERALS,
  cleanHex,
  cleanLook,
  isLookPresetId,
  type CardStyle,
  type LookPresetId,
  type LookSpec,
  type MobileLook,
} from '@/features/mobile/domain/mobile-look.model';
export { LOOK_PRESETS, lookPreset } from '@/features/mobile/domain/mobile-look-presets.utils';
export {
  resolveLook,
  type LookTier,
  type ResolvedLook,
} from '@/features/mobile/domain/mobile-look-resolve.utils';
export { lookAttrs, lookCssVars } from '@/features/mobile/domain/mobile-look-css.utils';
export {
  cardAlpha,
  contrastReport,
  ensureContrast,
  rgbOf,
  type ContrastCheck,
} from '@/features/mobile/domain/mobile-look-contrast.utils';
export {
  DRAG_SLOP,
  DRAG_SPAN,
  LONG_PRESS_MS,
  WARM_WHITE,
  dragPct,
  hsToRgb,
  kelvinToRgb,
  mixRgb,
  rgbVar,
  type Rgb,
} from '@/features/mobile/domain/mobile-orb.utils';
export {
  DIAL_ARC,
  DIAL_START_DEG,
  dialAngle,
  dialFraction,
  dialFractionAt,
  dialOffset,
} from '@/features/mobile/domain/mobile-dial.utils';

/** The colour a light shines (its RGB, hue, colour temperature, else warm white), from a Home Assistant state object of the `hass` the cards get. */
export const lightColor = (st: { state: string; attributes: object } | undefined): Rgb =>
  lightRgb(st as unknown as HAState | undefined);
