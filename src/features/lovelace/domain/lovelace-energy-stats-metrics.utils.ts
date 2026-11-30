import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';

// Money, carbon, comparison and unit choices of the energy statistics cards. Energy inside the cards is always kWh; these functions decide how it is shown. Pure.

export const ENERGY_UNITS = ['auto', 'Wh', 'kWh', 'MWh'] as const;
export type EnergyUnitChoice = (typeof ENERGY_UNITS)[number];
export type ShownUnit = Exclude<EnergyUnitChoice, 'auto'>;
const KWH_PER: Record<ShownUnit, number> = { Wh: 0.001, kWh: 1, MWh: 1000 };

/** The unit to draw an axis or a total in: the chosen one, or by the biggest value (under 1 kWh: Wh, from 10 000 kWh: MWh). `perUnit` is kWh in one shown unit. */
export function chooseEnergyUnit(
  maxKwh: number,
  choice: EnergyUnitChoice = 'auto',
): { unit: ShownUnit; perUnit: number } {
  const m = Number.isFinite(maxKwh) ? Math.abs(maxKwh) : 0;
  const unit: ShownUnit =
    choice !== 'auto' ? choice : m > 0 && m < 1 ? 'Wh' : m >= 10_000 ? 'MWh' : 'kWh';
  return { unit, perUnit: KWH_PER[unit] };
}

/** `12.4 kWh` for a value in kWh in a chosen unit (or a fitting one). `decimals` overrides the automatic count. */
export function energyLabel(
  kwh: number,
  choice: EnergyUnitChoice = 'auto',
  locale?: string,
  decimals?: number,
): string {
  if (!Number.isFinite(kwh)) return '';
  const { unit, perUnit } = chooseEnergyUnit(kwh, choice);
  const v = kwh / perUnit;
  const d = decimals ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
  return `${formatNumber(v, d, locale)} ${unit}`;
}

/** The part of a label without the unit, for axis ticks (the unit is written once). */
export const energyNumber = (kwh: number, perUnit: number, locale?: string): string => {
  const v = kwh / perUnit;
  return formatNumber(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2, locale);
};

/** What the energy cost: import times its price minus export times what the grid pays. A price that is missing counts as 0; null when neither price is known. */
export function energyCost(
  importKwh: number,
  exportKwh: number,
  importPrice: number | null,
  exportPrice: number | null,
): number | null {
  if (importPrice === null && exportPrice === null) return null;
  return importKwh * (importPrice ?? 0) - exportKwh * (exportPrice ?? 0);
}

/** `12.40 EUR` in the user's currency and language; a plain number and the code when Intl does not know the currency. */
export function moneyText(v: number, currency: string | undefined, locale?: string): string {
  if (!Number.isFinite(v)) return '';
  const code = currency && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : undefined;
  try {
    if (code) return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(v);
  } catch {
    // unknown currency: fall through
  }
  return `${formatNumber(v, 2, locale)}${code ? ` ${code}` : ''}`;
}

/** Grams of CO2 for the energy bought from the grid at `gramsPerKwh`. */
export const co2Grams = (kwh: number, gramsPerKwh: number): number =>
  Math.max(0, kwh) * Math.max(0, gramsPerKwh);

/** `850 g`, `12.4 kg`, `1.2 t`. */
export function co2Text(grams: number, locale?: string): string {
  if (!Number.isFinite(grams)) return '';
  const a = Math.abs(grams);
  if (a >= 1e6) return `${formatNumber(grams / 1e6, 2, locale)} t`;
  if (a >= 1000) return `${formatNumber(grams / 1000, a >= 1e4 ? 1 : 2, locale)} kg`;
  return `${formatNumber(grams, 0, locale)} g`;
}

/** The change from `previous` to `current` as a percent (+12.5 means 12.5 percent more); null when there is nothing to compare with. */
export function deltaPercent(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/** `+12%`, `-3.4%`, `0%`: whole percent from 10, one decimal below. */
export function deltaText(pct: number, locale?: string): string {
  const a = Math.abs(pct);
  const n = formatNumber(Math.round(pct * 10) / 10, a >= 10 ? 0 : 1, locale);
  return pct > 0 && !n.startsWith('+') ? `+${n}%` : `${n}%`;
}

/** A share 0..1 as whole percent text (`83%`), empty for null. */
export const percentText = (share: number | null): string =>
  share === null || !Number.isFinite(share)
    ? ''
    : `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`;
