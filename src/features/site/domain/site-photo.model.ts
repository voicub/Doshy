// The satellite photo of the site as the browser holds it: the stitched canvas and where it sits (src/features/site/data/site-photo.http.repository.ts makes it).

export type SitePhoto = {
  /** The stitched picture: row 0 is the north edge, column 0 the west edge. */
  canvas: HTMLCanvasElement;
  /** Site metres (x east, y south, so y0 is the north edge) the canvas covers: a little more than the radius square on every side. */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  zoom: number;
  metresPerPixel: number;
  /** Tiles that could not be loaded: painted plain grass, so the picture has no black holes. */
  failed: number;
  /** The provider's credit line, to show while the photo is on screen. */
  credit: string;
};
