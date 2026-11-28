// What the browser holds of a city model once loaded (a Vectiler run or an imported file), and what the owner types when importing one.
import type { ObjModel } from './site-city-obj.utils';

export type CityLoaded = {
  key: string;
  obj: ObjModel;
  /** zoom of the tiles the model was made from; sets its scale */
  z: number;
  /** the north-west tile, when known (always for a Vectiler run); without it the model's middle is put on the site's centre */
  origin?: { x: number; y: number };
  /** the model carries ground height (the terrain meshes are not a single quad) */
  terrain: boolean;
  from: 'vectiler' | 'file';
};

/** What the scene made of the loaded model for the current size and tier: for the panel's status line. */
export type CityStats = {
  buildings: number;
  roadTriangles: number;
  leftOut: number;
  hosts: number;
};

/** Where on Earth the model is: the zoom the model was made at and, when known, its north-west tile (both numbers, or neither). */
export type CityPlace = { z: number; x?: number; y?: number };
