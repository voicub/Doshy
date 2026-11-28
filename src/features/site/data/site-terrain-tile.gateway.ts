// SSRF: the only host ever contacted is the dataset's own, and only integers that passed `parseTerrainTile` are put into its fixed URL template.
import { injectable } from 'inversify';
import { readCapped } from '@/core/utils/read-capped.utils';
import { decodeTerrarium, MAX_TILE_PNG_BYTES } from '@/features/site/domain/png-terrarium.utils';
import type { ISiteTerrainTileGateway } from '@/features/site/domain/site-terrain-tile.gateway.interface';
import { terrainTileUrl, type TerrainTileId } from '@/features/site/domain/site-terrain-tiles.utils';
import { USER_AGENT } from '@/features/site/domain/site.constants';

const UPSTREAM_TIMEOUT_MS = 10_000;

@injectable()
export class SiteTerrainTileGateway implements ISiteTerrainTileGateway {
  async download(t: TerrainTileId): Promise<Uint8Array | null> {
    const res = await fetch(terrainTileUrl(t), { headers: { 'user-agent': USER_AGENT, accept: 'image/png' }, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), redirect: 'error' });
    if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').toLowerCase().startsWith('image/png')) return null;
    const length = Number(res.headers.get('content-length'));
    if (length > MAX_TILE_PNG_BYTES) return null;
    const bytes = await readCapped(res.body, MAX_TILE_PNG_BYTES, length);
    return bytes && decodeTerrarium(bytes) ? bytes : null; // a damaged answer is never cached
  }
}
