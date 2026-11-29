import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IMediaArtworkUseCase } from '@/features/devices/domain/media-artwork.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Artwork of a media_player, fetched with the server's token. Only HA's own proxy paths are followed. The home comes from `?home=` too: an <img> cannot send the header. */
export async function GET(req: Request) {
  const media = getInjection<IMediaArtworkUseCase>(DEVICES_TYPES.MediaArtworkUseCase);
  try {
    const a = await media.artwork(req);
    if (a.kind === 'invalid') return Response.json({ error: 'invalid entity' }, { status: 400 });
    if (a.kind === 'missing') return new Response(null, { status: 404 });
    return new Response(a.body, {
      headers: { 'Content-Type': a.type, 'Cache-Control': 'private, max-age=30' },
    });
  } catch (e) {
    return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
  }
}
