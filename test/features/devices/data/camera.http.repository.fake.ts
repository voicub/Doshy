import { FakeBase } from '@test/support/fake-base';
import type { CameraStill } from '@/features/devices/domain/camera-snapshot.model';
import type { ICameraRepository } from '@/features/devices/domain/camera.repository.interface';

/** Answers the queued stills in order and then `unchanged`, like a camera that stopped moving; remembers the validator each ask sent. */
export class FakeCameraRepository extends FakeBase<keyof ICameraRepository> implements ICameraRepository {
  private readonly queue: CameraStill[];

  constructor(...stills: CameraStill[]) {
    super();
    this.queue = stills;
  }

  async still(entity: string, etag: string | null, signal: AbortSignal): Promise<CameraStill> {
    await this.enter('still', [entity, etag, signal]);
    return this.queue.shift() ?? { kind: 'unchanged' };
  }
}
