import type { CameraSnapshot } from './camera-snapshot.model';

/**
 * Live snapshot of a camera for any card that shows one. `useSnapshot` is a React hook (call it from a component): it refreshes the
 * picture every `every` ms while the component is mounted and the page visible, and only then; read only.
 */
export interface ICameraSnapshotsService {
  /** `attempt` is a counter: bumping it starts over at once (a Try again button), the earlier timer is cancelled. */
  useSnapshot(entity: string, every: number, attempt?: number): CameraSnapshot;
}
