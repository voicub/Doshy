import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { HttpError } from '@/core/services/http/http.errors';
import type { ICameraUseCase } from '@/features/devices/domain/camera.usecase.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Cameras are private: no disk cache anywhere on the way, nothing sniffed into another type, never embedded by another origin.
const PRIVATE = {
  'Cache-Control': 'no-store, private',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/**
 * One still of a camera, fetched with the server's token (the token never reaches the browser). GET only: this route cannot move or control a camera.
 * Rate limited; answers 304 when the picture has not changed since the browser's `If-None-Match`.
 */
export async function GET(req: Request) {
  const camera = getInjection<ICameraUseCase>(DEVICES_TYPES.CameraUseCase);
  try {
    const a = await camera.still(req);
    switch (a.kind) {
      case 'invalid':
        return Response.json({ error: 'invalid entity' }, { status: 400, headers: PRIVATE });
      case 'limited':
        return Response.json(
          { error: 'too many requests' },
          { status: 429, headers: { ...PRIVATE, 'Retry-After': String(a.retryAfter) } },
        );
      case 'missing':
        return new Response(null, { status: 404, headers: PRIVATE });
      case 'tooLarge':
        return Response.json({ error: 'picture too large' }, { status: 502, headers: PRIVATE });
      case 'notModified':
        return new Response(null, {
          status: 304,
          headers: { ...PRIVATE, ETag: a.etag, 'Content-Type': a.type },
        });
      case 'image':
        return bytesResponse(a.bytes, {
          headers: { ...PRIVATE, ETag: a.etag, 'Content-Type': a.type },
        });
    }
  } catch (e) {
    if (e instanceof HttpError)
      return Response.json(
        { error: e.message, code: e.code },
        { status: e.status, headers: PRIVATE },
      );
    // never echo the upstream error: it can carry the Home Assistant address
    return Response.json({ error: 'camera unavailable' }, { status: 502, headers: PRIVATE });
  }
}
