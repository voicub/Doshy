import type { ICurtainAutomationClient } from '@/features/appliances/domain/curtain-automation.http.repository.interface';
import type { CurtainAutomationStatus } from '@/features/appliances/domain/curtain-automation.model';
import { FakeBase } from '@test/support/fake-base';

/** The browser port of the dawn rule's status: answers `current` (undefined = the server cannot be reached). */
export class FakeCurtainAutomationClient
  extends FakeBase<keyof ICurtainAutomationClient>
  implements ICurtainAutomationClient
{
  current: CurtainAutomationStatus | undefined;

  async status(): Promise<CurtainAutomationStatus | undefined> {
    await this.enter('status', []);
    return this.current;
  }
}
