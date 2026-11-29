import type { DbScope } from '@/core/services/db/database.service.interface';
import type { IGuestStatesGateway } from '@/features/guests/domain/guest-states.gateway.interface';
import { FakeBase } from '@test/support/fake-base';

export type StatesSource = (connectionId: string | null) => Promise<readonly unknown[]>;

/** Home Assistant's entity list from a function the test gives (default: no entities); the connection ids it was asked for are in `callsTo('load')`. */
export class FakeGuestStatesGateway
  extends FakeBase<keyof IGuestStatesGateway>
  implements IGuestStatesGateway
{
  constructor(private readonly source: StatesSource = async () => []) {
    super();
  }

  async load(scope: DbScope, connectionId: string | null): Promise<readonly unknown[]> {
    await this.enter('load', [scope, connectionId]);
    return this.source(connectionId);
  }
}
