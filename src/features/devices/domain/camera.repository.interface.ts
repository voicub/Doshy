import type { CameraStill } from '@/features/devices/domain/camera-snapshot.model';

/** The browser side of GET /api/ha/camera: one still of a camera of the home on screen. Read only. */
export interface ICameraRepository {
  /** Asks for the picture; `etag` is the validator of the one already shown. Rejects when the request cannot be made or the caller aborts (`signal`). */
  still(entity: string, etag: string | null, signal: AbortSignal): Promise<CameraStill>;
}
