import type { Outcome, OvertureAnswer, TerrainAnswer } from './site-external.utils';

/** The browser's port to the detailed ground and Overture routes. Never rejects: a failure is an `Outcome` (a 403 means third-party downloads are switched off). */
export interface ISiteExternalClient {
  /** The detailed ground: `n` grid nodes per side (odd) around the point, out to `radius` metres. */
  terrain(
    lat: number,
    lon: number,
    radius: number,
    n: number,
    signal: AbortSignal,
  ): Promise<Outcome<TerrainAnswer>>;
  /** The Overture Maps buildings within `radius` metres of the point. */
  overture(
    lat: number,
    lon: number,
    radius: number,
    signal: AbortSignal,
  ): Promise<Outcome<OvertureAnswer>>;
}
