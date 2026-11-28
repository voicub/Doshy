import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { CameraStill } from '@/features/devices/domain/camera-snapshot.model';
import type { ICameraRepository } from '@/features/devices/domain/camera.repository.interface';

@injectable()
export class CameraHttpRepository implements ICameraRepository {
  async still(entity: string, etag: string | null, signal: AbortSignal): Promise<CameraStill> {
    const res = await haFetch(`/api/ha/camera?entity=${encodeURIComponent(entity)}`, {
      cache: 'no-store',
      headers: etag ? { 'If-None-Match': etag } : {},
      signal: within(REQUEST_TIMEOUT_MS, signal),
    });
    if (res.status === 200) return { kind: 'image', blob: await res.blob(), etag: res.headers.get('ETag') };
    if (res.status === 304) return { kind: 'unchanged' };
    return res.status === 429 ? { kind: 'busy' } : { kind: 'failed' }; // 429: asked a moment too soon, the next round will do
  }
}
