import type { HaArea } from './ha-areas.utils';

/** Our own /api/ha/areas route, as the browser reads it. */
export interface IHaAreasClient {
  /** Throws an Error with the server's own text, `HTTP <status>`, or a sentence when the list cannot be read. */
  fetch(): Promise<{ areas: HaArea[]; entityArea: Record<string, string | null> }>;
}
