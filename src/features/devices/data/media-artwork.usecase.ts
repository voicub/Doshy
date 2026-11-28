import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import {
  MEDIA_PLAYER_ENTITY,
  artworkPathOf,
} from '@/features/devices/domain/media-artwork.utils';
import type {
  ArtworkAnswer,
  IMediaArtworkUseCase,
} from '@/features/devices/domain/media-artwork.usecase.interface';

@injectable()
export class MediaArtworkUseCase implements IMediaArtworkUseCase {
  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async artwork(req: Request): Promise<ArtworkAnswer> {
    const entity = new URL(req.url).searchParams.get('entity') ?? '';
    if (!MEDIA_PLAYER_ENTITY.test(entity)) return { kind: 'invalid' };
    const fetchHa = this.ha.fetchOf(this.ha.resolve(req, { fromQuery: true }));
    const st = await fetchHa(`states/${entity}`);
    if (!st.ok) return { kind: 'missing' };
    const picture = artworkPathOf(await st.json());
    if (!picture) return { kind: 'missing' };
    const img = await fetchHa(picture.slice('/api/'.length));
    if (!img.ok || !img.body) return { kind: 'missing' };
    const type = img.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) return { kind: 'missing' };
    return { kind: 'image', body: img.body, type };
  }
}
