import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { badRequest } from '@/core/services/db/validate.utils';
import { DB_TYPES } from '@/core/services/db/db.types';
import {
  assertHomesEditable,
  createHome,
  deleteHome,
  homeSecret,
  homesLockedReason,
  isHomeId,
  listHomes,
  noteHomeResult,
  parseHomePatch,
  parseNewHome,
  parseToken,
  updateHome,
} from '@/core/services/home-assistant/ha-connections.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { mainConfigured } from '@/core/services/home-assistant/ha-server.utils';
import { assertHostAllowed, parseHaUrl } from '@/core/services/home-assistant/ha-url.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type { IHomesUseCase } from '@/features/homes/domain/homes.usecase.interface';
import { MAIN_NAME, type Home, type HomesAnswer, type TestResult } from '@/features/homes/domain/homes.model';

/** The homes of the Homes manager: extra Home Assistants kept in `ha_connections` (the registry itself is core's: the Home Assistant service needs it for every request). */
@injectable()
export class HomesUseCase implements IHomesUseCase {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  overview(scope: DbScope): HomesAnswer {
    return {
      main: { name: MAIN_NAME, configured: mainConfigured() },
      homes: listHomes(this.database.open(scope)),
      locked: homesLockedReason(),
    };
  }

  assertEditable(): void {
    assertHomesEditable();
  }

  async add(scope: DbScope, body: unknown): Promise<Home> {
    const input = parseNewHome(body);
    await assertHostAllowed(input.url);
    return createHome(this.database.open(scope), input);
  }

  async update(scope: DbScope, id: string, body: unknown): Promise<Home> {
    const patch = parseHomePatch(body);
    if (!Object.keys(patch).length) throw badRequest('Nothing to change.');
    if (patch.url !== undefined) await assertHostAllowed(patch.url);
    return updateHome(this.database.open(scope), id, patch);
  }

  remove(scope: DbScope, id: string, movePlans: boolean): void {
    deleteHome(this.database.open(scope), id, movePlans);
  }

  async test(scope: DbScope, body: unknown): Promise<TestResult> {
    if (!isRecord(body)) throw badRequest('Send the address and token as JSON.');
    const db = this.database.open(scope);
    const id = body.id === undefined ? null : body.id;
    if (id !== null && !isHomeId(id)) throw badRequest('That home is not set up (any more).');
    let baseUrl: string;
    let token: string;
    if (id === null) {
      baseUrl = parseHaUrl(body.url);
      token = parseToken(body.token);
    } else {
      const saved = homeSecret(db, id);
      baseUrl = body.url === undefined ? saved.baseUrl : parseHaUrl(body.url);
      if (body.token === undefined && new URL(baseUrl).origin !== new URL(saved.baseUrl).origin)
        throw badRequest('Enter the token again to try a different address.');
      token = body.token === undefined ? saved.token : parseToken(body.token);
    }
    const result = await this.ha.probe(baseUrl, token);
    if (id !== null && body.url === undefined && body.token === undefined)
      noteHomeResult(db, id, result.ok ? null : result.error);
    return result;
  }
}
