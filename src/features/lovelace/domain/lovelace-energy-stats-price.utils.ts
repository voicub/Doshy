import { resolvePrice } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import type { StatsSources } from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import { numberOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// The money and carbon inputs of the energy cards, from the card's own settings or the Energy dashboard. Pure: states come in as a plain map.

export type PriceConfig = {
  price_entity?: string;
  price?: number;
  export_price_entity?: string;
  export_price?: number;
};
export type Co2Config = { co2_entity?: string; co2_factor?: number };

const entityNumber = (states: HassStates, id: string | undefined): number | null =>
  id ? numberOf(states[id]) : null;
const fixed = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

/** Price per kWh bought and sold: the price entity of the card, else its fixed number, else the Energy dashboard's price (its entity or its number). Null when none is known. */
export function resolvePrices(
  cfg: PriceConfig,
  sources: StatsSources,
  states: HassStates,
): { buy: number | null; sell: number | null } {
  const stateOf = (id: string): string | undefined => states[id]?.state;
  const entityBuy = entityNumber(states, cfg.price_entity);
  const entitySell = entityNumber(states, cfg.export_price_entity);
  return {
    buy:
      entityBuy !== null && entityBuy >= 0
        ? entityBuy
        : (fixed(cfg.price) ?? resolvePrice(sources.importPrice, stateOf)),
    sell:
      entitySell !== null && entitySell >= 0
        ? entitySell
        : (fixed(cfg.export_price) ?? resolvePrice(sources.exportPrice, stateOf)),
  };
}

/** Grams of CO2 per kWh of grid electricity: the entity's state (a `kg` unit is converted), else the fixed factor, else null. */
export function co2Intensity(cfg: Co2Config, states: HassStates): number | null {
  const id = cfg.co2_entity;
  const v = entityNumber(states, id);
  if (v !== null && v >= 0) return /kg/i.test(unitOf(id ? states[id] : undefined)) ? v * 1000 : v;
  return fixed(cfg.co2_factor);
}
