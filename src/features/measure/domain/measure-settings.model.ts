import { isRecord } from '@/core/utils/guards.utils';
import { DEFAULT_WALKWAY, WALKWAYS } from '@/features/measure/domain/fit.utils';

/** The owner's choices for the measuring tools: kept with the other settings, the same on every plan. */
export type MeasureSettings = {
  /** Every wall's inner and outer face length on the plan. */
  wallLengths: boolean;
  /** Area and the way round in every room label. */
  roomAreas: boolean;
  /** The walkway the "Does it fit here?" check wants between a piece and its neighbours (m). */
  walkway: number;
};

export const DEFAULT_MEASURE_SETTINGS: MeasureSettings = {
  wallLengths: false,
  roomAreas: false,
  walkway: DEFAULT_WALKWAY,
};

/** Whatever was stored, checked field by field: a hand-edited file must not turn on a walkway of 40 m. */
export function readMeasureSettings(saved: unknown): MeasureSettings {
  const s = isRecord(saved) ? saved : {};
  return {
    wallLengths: s.wallLengths === true,
    roomAreas: s.roomAreas === true,
    walkway: WALKWAYS.find((w) => w === s.walkway) ?? DEFAULT_WALKWAY,
  };
}
