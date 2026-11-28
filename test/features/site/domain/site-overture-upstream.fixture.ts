// A pretend Overture Maps: a PMTiles archive holding the building tiles around a London site, and a `fetch` that answers the STAC catalogue and the archive's range requests.
import { tileOf } from '@/features/site/domain/geo.utils';
import {
  OVERTURE_ZOOM,
  overtureTiles,
  type TileId,
} from '@/features/site/domain/site-overture.utils';
import { worldPixel } from '@/features/site/domain/site-terrain-tiles.utils';
import {
  mvtLayer,
  mvtTile,
  pmtilesArchive,
  square,
  type FixtureFeature,
} from '@test/features/site/domain/site-overture.fixture';

export const SITE_CENTER = { lat: 51.4779, lon: -0.0015 };
export const RELEASE = '2026-11-18.0';
export const ARCHIVE_URL = `https://tiles.overturemaps.org/${RELEASE}/buildings.pmtiles`;
export const STAC_ROOT_URL = 'https://stac.overturemaps.org/catalog.json';
export const THEME_URL = `https://stac.overturemaps.org/${RELEASE}/buildings/catalog.json`;
export const OVERTURE_QUERY = '?lat=51.4779&lon=-0.0015&radius=250';
export const overtureParams = (query = OVERTURE_QUERY) => new URLSearchParams(query);
export const RADIUS = 250;

/** The tile that holds the site centre, and the site centre in that tile's own units (4096 per tile). */
export const HOME_TILE = tileOf(SITE_CENTER.lat, SITE_CENTER.lon, OVERTURE_ZOOM);
const [CX, CY] = worldPixel(SITE_CENTER.lat, SITE_CENTER.lon, OVERTURE_ZOOM).map((v, i) =>
  Math.round((v / 256 - (i ? HOME_TILE.y : HOME_TILE.x)) * 4096),
);

/** Every tile one site load reads. */
export const siteTiles = (): TileId[] => overtureTiles(SITE_CENTER, RADIUS) ?? [];

/** A house of 80 units a side that many metres east and south of the site centre (`dx`, `dy` in tile units). */
export const house = (
  id: string,
  dx: number,
  dy: number,
  props: FixtureFeature['props'] = {},
): FixtureFeature => ({
  props: { id, height: 12, class: 'residential', ...props },
  polygons: [[square(CX + dx, CY + dy, 80)]],
});

export const HOUSE_A = 'aaaaaaaa-1111-2222-3333-444444444444';
export const HOUSE_B = 'bbbbbbbb-1111-2222-3333-444444444444';

/** The archive of the tiles a load of the site reads: `houses` stand in the home tile, the others are empty. */
export function siteArchive(houses: FixtureFeature[]): Uint8Array {
  const tiles = siteTiles().map((t) => ({
    ...t,
    bytes: mvtTile([
      mvtLayer('building', t.x === HOME_TILE.x && t.y === HOME_TILE.y ? houses : []),
    ]),
  }));
  return pmtilesArchive(tiles, { leafSize: 1, minZoom: 5, maxZoom: 14 });
}

export type UpstreamOptions = {
  stac?: Partial<Record<'root' | 'theme', unknown>>;
  /** every archive request fails with this status (default 503) */
  failArchive?: boolean;
  status?: number;
  /** every request rejects like a network failure */
  offline?: boolean;
};

/** A fake Overture: STAC answers and the archive (leaf directories on); counts every request. */
export function fakeOverture(file: Uint8Array, over: UpstreamOptions = {}) {
  const urls: string[] = [];
  const ranges: string[] = [];
  const fetchFn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    urls.push(url);
    if (over.offline) throw new TypeError('fetch failed');
    if (url === STAC_ROOT_URL) return Response.json(over.stac?.root ?? { latest: RELEASE });
    if (url === THEME_URL)
      return Response.json(
        over.stac?.theme ?? {
          links: [
            { rel: 'root', href: STAC_ROOT_URL },
            { rel: 'pmtiles', href: ARCHIVE_URL },
          ],
        },
      );
    if (url === ARCHIVE_URL) {
      const range = new Headers(init?.headers).get('range') ?? '';
      ranges.push(range);
      const m = /^bytes=(\d+)-(\d+)$/.exec(range);
      if (!m || over.failArchive) return new Response('nope', { status: over.status ?? 503 });
      return new Response(file.slice(Number(m[1]), Number(m[2]) + 1), { status: 206 });
    }
    return new Response('unexpected host', { status: 404 });
  };
  return { fetchFn, urls, ranges };
}

/** An archive that holds a tile somewhere else only: every tile of the site is "not there" (no buildings). */
export const emptyArchive = (): Uint8Array =>
  pmtilesArchive([{ z: OVERTURE_ZOOM, x: 1, y: 1, bytes: mvtTile([mvtLayer('building', [])]) }], {
    leafSize: 1,
    minZoom: 5,
    maxZoom: 14,
  });
