import { FakeBase } from '@test/support/fake-base';
import type { IDeviceActionsService } from '@/features/devices/domain/device-actions.service.interface';
import type { HAState, ServiceCall } from '@/features/devices/domain/ha-state.model';

/** Records the controls pressed; `runService` answers null (it worked) unless a test queues `failNext('runService', 'Home Assistant refused')`, which it then answers as the message. */
export class FakeDeviceActionsService
  extends FakeBase<keyof IDeviceActionsService>
  implements IDeviceActionsService
{
  async runService(call: ServiceCall): Promise<string | null> {
    try {
      await this.enter('runService', [call]);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  patchState(entityId: string, attributes: Partial<HAState['attributes']>, state?: string): void {
    this.record('patchState', [entityId, attributes, state]);
  }
}
