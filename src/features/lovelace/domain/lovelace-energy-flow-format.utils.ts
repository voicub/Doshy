import {
  clamp,
  durationText,
  formatNumber,
} from '@/features/lovelace/domain/lovelace-format.utils';
import type { FlowUnit } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';

// Text for the energy cards: a power as number and unit (auto scaling W to kW, or fixed), a percentage, and how long a battery needs to fill or empty. Pure.

export type PowerParts = { num: string; unit: 'W' | 'kW'; text: string };

/** `1480` -> 1.48 kW (auto), `640` -> 640 W. `decimals` overrides the number of decimals. A fixed unit is always used. */
export function powerParts(
  w: number,
  unit: FlowUnit = 'auto',
  decimals?: number,
  locale?: string,
): PowerParts {
  const v = Number.isFinite(w) ? w : 0;
  const useKw = unit === 'kW' || (unit === 'auto' && Math.round(Math.abs(v)) >= 1000);
  const abs = useKw ? v / 1000 : v;
  const d = decimals ?? (useKw ? (Math.abs(abs) >= 10 ? 1 : 2) : 0);
  const num = formatNumber(Math.abs(abs) < 0.5 * 10 ** -d ? 0 : abs, d, locale);
  const u = useKw ? 'kW' : 'W';
  return { num, unit: u, text: `${num} ${u}` };
}

/** 0..1 as `72%`; null as an empty string. */
export const percentText = (ratio: number | null, locale?: string): string =>
  ratio === null ? '' : `${formatNumber(clamp(ratio, 0, 1) * 100, 0, locale)}%`;

/** How long a battery of `capacityKwh` at `soc` percent needs to reach full (charging, negative `w`) or empty (discharging, positive `w`); null when it is idle or unknown. */
export function batteryEta(
  soc: number | null,
  capacityKwh: number | undefined,
  w: number,
  idleW = 10,
): { seconds: number; to: 'full' | 'empty'; text: string } | null {
  if (soc === null || !capacityKwh || capacityKwh <= 0 || Math.abs(w) <= idleW) return null;
  const charging = w < 0;
  const kwhLeft = (capacityKwh * (charging ? 100 - clamp(soc, 0, 100) : clamp(soc, 0, 100))) / 100;
  const seconds = (kwhLeft * 1000 * 3600) / Math.abs(w);
  if (!Number.isFinite(seconds)) return null;
  return { seconds, to: charging ? 'full' : 'empty', text: durationText(seconds) };
}
