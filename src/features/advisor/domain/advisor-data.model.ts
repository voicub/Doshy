import type { HourPoint, PvSlot } from '@/features/advisor/domain/advisor-forecast.utils';
import type { PriceSlot } from '@/features/advisor/domain/advisor-prices.utils';
import type { WeatherChange } from '@/features/advisor/domain/advisor.utils';

export type AdvisorPlace = { lat: number; lon: number };

/** What GET /api/advisor/data answers: prices, solar and weather hours plus the notes that say what could not be read. */
export type AdvisorData = {
  prices: PriceSlot[];
  pv: PvSlot[];
  hours: HourPoint[];
  zone: string;
  place: AdvisorPlace | null;
  updatedAt: number;
  notes: string[];
  currency: string;
  weatherChange: WeatherChange | null;
};
