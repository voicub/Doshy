import type { DbScope } from '@/core/services/db/database.service.interface';

/** Home Assistant's entity list for the guest "live states" route. Server only. */
export interface IGuestStatesGateway {
  /** The entity list of the home `connectionId` names (null: the main home), shared with the owner's one-second copy. Throws when that home cannot be asked. */
  load(scope: DbScope, connectionId: string | null): Promise<readonly unknown[]>;
}
