import type { CameraSnapshot } from '@/features/devices/domain/camera-snapshot.model';

/**
 * Live snapshot of a camera for any card that shows one. `useSnapshot` is a React hook (call it from a component): it refreshes the
 * picture every `every` ms while the component is mounted and the page visible, and only then; read only.
 */
export interface ICameraSnapshotsService {
  useSnapshot(entity: string, every: number): CameraSnapshot;
}
