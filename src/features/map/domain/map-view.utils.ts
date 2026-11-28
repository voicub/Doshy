// The slippy map's maths: Web Mercator, which tiles are on screen, zoom and pan keeping the point under the finger still, fitting a set of places, pinch.
// Pure (no React, no DOM): src/features/map/presentation/map-view.tsx draws what this says.

export const TILE = 256;
/** Web Mercator stops here: the world is a square, the poles are cut off. */
export const MAX_LAT = 85.0511287798;
const EARTH_RADIUS_M = 6371008.8;
const EQUATOR_M = 2 * Math.PI * 6378137;
const rad = (d: number) => (d * Math.PI) / 180;

/** The centre of the map and how far in it is (fractional while pinching: tiles use the nearest whole zoom and are scaled). */
export type MapPos = { lat: number; lon: number; zoom: number };
export type Size = { w: number; h: number };
export type Px = { x: number; y: number };
export type Geo = { lat: number; lon: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const worldPx = (zoom: number): number => TILE * 2 ** zoom;

/** Longitude and latitude as 0..1 across the whole world (x west to east, y north to south). */
export function toUnit(g: Geo): Px {
  const s = Math.sin(rad(clamp(g.lat, -MAX_LAT, MAX_LAT)));
  return { x: (g.lon + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
}

export function fromUnit(u: Px): Geo {
  const lon = u.x * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * u.y))) * 180) / Math.PI;
  return { lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

/** Where a place is on screen (pixels from the top left of the map). */
export function project(pos: MapPos, size: Size, g: Geo): Px {
  const c = toUnit(pos);
  const u = toUnit(g);
  const world = worldPx(pos.zoom);
  let dx = u.x - c.x;
  if (dx > 0.5)
    dx -= 1; // the short way round the globe, so a place just across the date line is next to us
  else if (dx < -0.5) dx += 1;
  return { x: size.w / 2 + dx * world, y: size.h / 2 + (u.y - c.y) * world };
}

/** The place under a screen point. */
export function unproject(pos: MapPos, size: Size, p: Px): Geo {
  const c = toUnit(pos);
  const world = worldPx(pos.zoom);
  return fromUnit({
    x: c.x + (p.x - size.w / 2) / world,
    y: clamp(c.y + (p.y - size.h / 2) / world, 0, 1),
  });
}

/** Ground metres in one screen pixel at a latitude. */
export const metresPerPixel = (lat: number, zoom: number): number =>
  (EQUATOR_M * Math.cos(rad(lat))) / worldPx(zoom);

/** The radius of a real-world circle in screen pixels (true metres at that latitude, not at the equator). */
export const radiusPx = (radiusM: number, lat: number, zoom: number): number =>
  radiusM / metresPerPixel(lat, zoom);

/** Great-circle distance in metres. */
export function distanceM(a: Geo, b: Geo): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The smallest zoom at which the world still fills the screen's height (nothing but tiles in view). */
export const minZoomFor = (size: Size): number =>
  Math.max(0, Math.log2(Math.max(size.h, 1) / TILE));

export const clampZoom = (zoom: number, size: Size, maxZoom: number): number =>
  clamp(zoom, Math.min(minZoomFor(size), maxZoom), maxZoom);

/** Keeps the centre inside the world (north-south only: east-west wraps). */
export function settle(pos: MapPos, size: Size, maxZoom: number): MapPos {
  const zoom = clampZoom(pos.zoom, size, maxZoom);
  const half = size.h / 2 / worldPx(zoom);
  const u = toUnit(pos);
  const y = half >= 0.5 ? 0.5 : clamp(u.y, half, 1 - half);
  const g = fromUnit({ x: u.x, y });
  return { lat: g.lat, lon: g.lon, zoom };
}

/** Put the place `anchor` (a point of the map) under the screen point `at`, at `zoom`. Zooming about a point, pinching and dragging are all this. */
export function placeAt(anchor: Geo, at: Px, zoom: number, size: Size, maxZoom: number): MapPos {
  const z = clampZoom(zoom, size, maxZoom);
  const a = toUnit(anchor);
  const world = worldPx(z);
  const g = fromUnit({
    x: a.x - (at.x - size.w / 2) / world,
    y: clamp(a.y - (at.y - size.h / 2) / world, 0, 1),
  });
  return settle({ lat: g.lat, lon: g.lon, zoom: z }, size, maxZoom);
}

/** Zoom to `zoom`, the point under `at` staying where it is (wheel, double tap, the +/- buttons use the middle of the screen). */
export const zoomAbout = (pos: MapPos, size: Size, at: Px, zoom: number, maxZoom: number): MapPos =>
  placeAt(unproject(pos, size, at), at, zoom, size, maxZoom);

/** Move the map by a drag of `dx`, `dy` screen pixels (the ground follows the finger). */
export const pan = (pos: MapPos, size: Size, dx: number, dy: number, maxZoom: number): MapPos =>
  placeAt(
    unproject(pos, size, { x: size.w / 2, y: size.h / 2 }),
    { x: size.w / 2 + dx, y: size.h / 2 + dy },
    pos.zoom,
    size,
    maxZoom,
  );

/** Two fingers moved from `prev` to `next`: zoom by how much they spread, and the ground under their midpoint follows the midpoint. */
export function pinch(
  pos: MapPos,
  size: Size,
  prev: readonly [Px, Px],
  next: readonly [Px, Px],
  maxZoom: number,
): MapPos {
  const gap = (p: readonly [Px, Px]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  const mid = (p: readonly [Px, Px]): Px => ({
    x: (p[0].x + p[1].x) / 2,
    y: (p[0].y + p[1].y) / 2,
  });
  const was = gap(prev);
  const zoom = was < 1 ? pos.zoom : pos.zoom + Math.log2(Math.max(gap(next), 1) / was);
  return placeAt(unproject(pos, size, mid(prev)), mid(next), zoom, size, maxZoom);
}

export type TilePlace = {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
  size: number;
  key: string;
};

/** The tiles that cover the screen plus `margin` pixels all round (so a drag shows pictures already on their way): whole-number zoom nearest the map's, each placed (and scaled) in screen pixels. x wraps round the globe, y outside the world is skipped. */
export function visibleTiles(pos: MapPos, size: Size, maxZoom: number, margin = 0): TilePlace[] {
  const z = clamp(Math.round(pos.zoom), 0, maxZoom);
  const n = 2 ** z;
  const px = (TILE * 2 ** pos.zoom) / n; // one tile on screen
  const c = toUnit(pos);
  const originX = size.w / 2 - c.x * n * px; // screen x of tile column 0 (unwrapped)
  const originY = size.h / 2 - c.y * n * px;
  const x0 = Math.floor((-margin - originX) / px);
  const x1 = Math.floor((size.w + margin - originX) / px);
  const y0 = Math.max(0, Math.floor((-margin - originY) / px));
  const y1 = Math.min(n - 1, Math.floor((size.h + margin - originY) / px));
  const out: TilePlace[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const wrapped = ((x % n) + n) % n;
      out.push({
        z,
        x: wrapped,
        y,
        left: originX + x * px,
        top: originY + y * px,
        size: px,
        key: `${z}/${x}/${y}`,
      });
    }
  }
  return out;
}

/** A place, optionally with a radius in metres (a zone): what the view should fit. */
export type Extent = Geo & { radius?: number };

/** The view that shows all of `places` (zones with their whole circle) with `pad` pixels to spare, never closer than `maxFit` zoom. undefined for nothing to show. */
export function fitPlaces(
  places: readonly Extent[],
  size: Size,
  pad: number,
  maxZoom: number,
  maxFit = 17,
): MapPos | undefined {
  if (!places.length) return undefined;
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const p of places) {
    const dLat = ((p.radius ?? 0) / EARTH_RADIUS_M) * (180 / Math.PI);
    const dLon = dLat / Math.max(Math.cos(rad(p.lat)), 0.01);
    for (const g of [
      { lat: p.lat + dLat, lon: p.lon - dLon },
      { lat: p.lat - dLat, lon: p.lon + dLon },
    ]) {
      const u = toUnit(g);
      x0 = Math.min(x0, u.x);
      x1 = Math.max(x1, u.x);
      y0 = Math.min(y0, u.y);
      y1 = Math.max(y1, u.y);
    }
  }
  // ponytail: no wrap across the date line (a household does not straddle it); fits the long way round instead
  const fit = Math.min(
    (size.w - 2 * pad) / (TILE * Math.max(x1 - x0, 1e-9)),
    (size.h - 2 * pad) / (TILE * Math.max(y1 - y0, 1e-9)),
  );
  const centre = fromUnit({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  return settle(
    { ...centre, zoom: Math.min(Math.log2(Math.max(fit, 1e-9)), maxFit) },
    size,
    maxZoom,
  );
}

/** "100 m", "1.2 km", "25 km". */
export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  return `${km < 10 ? Math.round(km * 10) / 10 : Math.round(km)} km`;
}

/** The scale bar: the round distance (1, 2 or 5 times a power of ten) that fits in `maxPx` pixels, and how wide it is on screen. */
export function scaleBar(mPerPx: number, maxPx: number): { metres: number; px: number } {
  const raw = mPerPx * maxPx;
  const base = 10 ** Math.floor(Math.log10(raw));
  const metres = [5, 2, 1].map((k) => k * base).find((m) => m <= raw) ?? base;
  return { metres, px: metres / mPerPx };
}
