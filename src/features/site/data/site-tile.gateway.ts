import { injectable } from 'inversify';
import { readCapped } from '@/core/utils/read-capped.utils';
import { sniffImage } from '@/core/utils/image-sniff.utils';
import type { ISiteTileGateway } from '@/features/site/domain/site-tile.gateway.interface';
import { MAX_TILE_BYTES, tileUrl, type TileId, type TileProvider } from '@/features/site/domain/site-tiles.utils';

const TILE_USER_AGENT = 'doshy/1.0 (+https://github.com/voicub/Doshy; self-hosted home dashboard; map and satellite backdrop)';
const UPSTREAM_TIMEOUT_MS = 10_000;

@injectable()
export class SiteTileGateway implements ISiteTileGateway {
  async download(provider: TileProvider, tile: TileId): Promise<Uint8Array | null> {
    const res = await fetch(tileUrl(provider, tile), { headers: { 'user-agent': TILE_USER_AGENT, accept: 'image/*' }, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), redirect: 'error' });
    if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').toLowerCase().startsWith('image/')) return null;
    const length = Number(res.headers.get('content-length'));
    if (length > MAX_TILE_BYTES) return null;
    const bytes = await readCapped(res.body, MAX_TILE_BYTES, length);
    return bytes && sniffImage(bytes) ? bytes : null;
  }
}
