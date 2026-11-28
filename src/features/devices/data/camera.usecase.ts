import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import { HOME_HEADER } from '@/core/services/home-assistant/ha-server.utils';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { readCapped } from '@/core/utils/read-capped.utils';
import {
  CAMERA_ENTITY,
  IMAGE_TYPE,
  MAX_BYTES,
  TIMEOUT_MS,
  etagOf,
  makeLimiter,
} from '@/features/devices/domain/camera-proxy.utils';
import type { CameraAnswer, ICameraUseCase } from '@/features/devices/domain/camera.usecase.interface';

@injectable()
export class CameraUseCase implements ICameraUseCase {
  private readonly limit = makeLimiter();

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  /** Answers 304 (`notModified`) when the picture has not changed since the caller's `If-None-Match`. */
  async still(req: Request): Promise<CameraAnswer> {
    const entity = new URL(req.url).searchParams.get('entity') ?? '';
    if (!CAMERA_ENTITY.test(entity)) return { kind: 'invalid' };
    const gate = this.limit(`${(req.headers.get(HOME_HEADER) ?? '').slice(0, 16)}|${entity}`); // the same camera name in two homes is two cameras
    if (!gate.ok) return { kind: 'limited', retryAfter: gate.retryAfter };
    const res = await this.ha.fetchOf(this.ha.resolve(req))(`camera_proxy/${entity}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !res.body || !IMAGE_TYPE.test(type)) return { kind: 'missing' };
    const length = Number(res.headers.get('content-length') ?? 0);
    const bytes = length > MAX_BYTES ? null : await readCapped(res.body, MAX_BYTES, length);
    if (!bytes) return { kind: 'tooLarge' };
    const etag = etagOf(bytes);
    const mime = type.split(';')[0];
    return req.headers.get('if-none-match') === etag
      ? { kind: 'notModified', type: mime, etag }
      : { kind: 'image', bytes, type: mime, etag };
  }
}
