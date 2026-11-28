// The shared body of src/app/api/ha/zones and src/app/api/ha/persons: same-origin + rate limit, bounded JSON body, the home of the request, plain-sentence errors.
import { inject, injectable } from 'inversify';
import { HttpError } from '@/core/services/http/http.errors';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { errorMessage } from '@/core/utils/guards.utils';
import { MapError, UNREACHABLE } from '@/features/map/domain/map.errors';
import type { IMapGateway } from '@/features/map/domain/map.gateway.interface';
import type { IMapUseCase, MapAction } from '@/features/map/domain/map.usecase.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import type { IPersonsGateway } from '@/features/map/domain/persons.gateway.interface';
import type { IZonesGateway } from '@/features/map/domain/zones.gateway.interface';

const MAX_BODY = 8192;
const noStore = { 'cache-control': 'no-store' };

async function readBody(req: Request): Promise<unknown> {
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json'))
    throw new MapError(415, 'Send JSON.');
  const text = await req.text().catch(() => '');
  if (text.length > MAX_BODY) throw new MapError(413, 'That request is too large.');
  try {
    return JSON.parse(text);
  } catch {
    throw new MapError(400, 'Send valid JSON.');
  }
}

@injectable()
export class MapUseCase implements IMapUseCase {
  constructor(
    @inject(HTTP_TYPES.HttpService) private readonly http: IHttpService,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(MAP_TYPES.MapGateway) private readonly map: IMapGateway,
    @inject(MAP_TYPES.ZonesGateway) private readonly zonesGateway: IZonesGateway,
    @inject(MAP_TYPES.PersonsGateway) private readonly personsGateway: IPersonsGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  zones(req: Request, action: MapAction): Promise<Response> {
    const gateway = this.zonesGateway;
    return this.run(req, action, {
      list: (home) => gateway.list(home),
      create: (home, body) => gateway.create(home, body),
      update: (home, body) => gateway.update(home, body),
      delete: (home, body) => gateway.delete(home, body),
    });
  }

  persons(req: Request, action: MapAction): Promise<Response> {
    const gateway = this.personsGateway;
    return this.run(req, action, {
      list: (home) => gateway.list(home),
      create: (home, body) => gateway.create(home, body),
      update: (home, body) => gateway.update(home, body),
      delete: (home, body) => gateway.delete(home, body),
    });
  }

  /** Runs `action` for this request's home. Changes (create, update, delete) are rate limited and carry a JSON body; a list is read-only. */
  private async run(
    req: Request,
    action: MapAction,
    handlers: Record<MapAction, (home: HaHome, body: unknown) => Promise<unknown>>,
  ): Promise<Response> {
    const write = action !== 'list';
    const refused = this.http.refuse(req, write ? 'write' : undefined);
    if (refused) return refused;
    try {
      const body = write ? await readBody(req) : null;
      const home = this.ha.resolve(req);
      await this.map.allow(home);
      return Response.json(await handlers[action](home, body), { headers: noStore });
    } catch (e) {
      if (e instanceof MapError)
        return Response.json({ error: e.message }, { status: e.status, headers: noStore });
      if (e instanceof HttpError) return this.ha.failure(e);
      this.logger.error('map zones/persons:', errorMessage(e));
      return Response.json({ error: UNREACHABLE }, { status: 502, headers: noStore });
    }
  }
}
