import { useCameraSnapshot } from '@/features/devices/application/use-camera-snapshot';
import type { ICameraRepository } from '@/features/devices/domain/camera.repository.interface';
import type { ICameraSnapshotsService } from '@/features/devices/domain/camera-snapshots.service.interface';

/**
 * The contract other features resolve to show a camera still without importing this feature's hooks. A plain object, not a class:
 * the React rules of hooks refuse a hook inside a class method.
 */
export const createCameraSnapshotsService = (
  repository: ICameraRepository,
): ICameraSnapshotsService => ({
  useSnapshot: (entity, every) => useCameraSnapshot(repository, entity, every),
});
