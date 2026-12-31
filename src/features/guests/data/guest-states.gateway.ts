// Home Assistant's entity list for the guest "live states" route: the same shared one-second cache the owner's /api/ha/states uses (one fetch from Home Assistant serves
// everybody), parsed once per change. The use case cuts it down to the plan's made-up ids (guest-plan.utils.ts); nothing else of it is ever sent to a guest.
// Which home it asks is decided by the plan the link belongs to (`homeOf` of the shared plan repository), never by anything the guest sends.
import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { haFor, resolveHaIn } from '@/core/services/home-assistant/ha-server.utils';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesGateway } from '@/features/devices/domain/ha-states.gateway.interface';
import { expiringMap } from '@/core/utils/expiring-map.utils';
import type { IGuestStatesGateway } from '@/features/guests/domain/guest-states.gateway.interface';

const PARSED_KEEP_MS = 5 * 60_000;

@injectable()
export class GuestStatesGateway implements IGuestStatesGateway {
  // The parsed list of a home is the size of its entity list (megabytes): kept while guests keep asking, forgotten 5 minutes after the last one.
  private readonly parsed = expiringMap<{ etag: string; list: readonly unknown[] }>(MAX_HOMES + 1, PARSED_KEEP_MS);

  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(DEVICES_TYPES.StatesGateway) private readonly states: IHaStatesGateway,
  ) {}

  async load(scope: DbScope, connectionId: string | null): Promise<readonly unknown[]> {
    const home = resolveHaIn(this.database.open(scope), connectionId);
    const { body, etag } = await this.states.shared(home.id, async () => {
      const res = await haFor(home)('states');
      if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
      return res.json();
    });
    let kept = this.parsed.get(home.id);
    if (kept?.etag !== etag) {
      const list: unknown = JSON.parse(body);
      this.parsed.set(home.id, (kept = { etag, list: Array.isArray(list) ? list : [] }));
    }
    return kept.list;
  }
}
