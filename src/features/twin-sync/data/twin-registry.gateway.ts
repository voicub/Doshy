import { inject, injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { guardedCache } from '@/core/services/home-assistant/ha-guarded-cache.utils';
import { HaWebSocket, allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { wsCommand, type SocketFactory } from '@/core/services/home-assistant/ha-ws-command.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ITwinRegistryGateway } from '@/features/twin-sync/domain/twin-registry.gateway.interface';
import {
  registryFromTemplate,
  registryFromWs,
  type HaRegistry,
} from '@/features/twin-sync/domain/twin-registry.model';

const FAILURE = 'Home Assistant did not accept a registry command';
// Under the browser's 15 s together with the template fallback below (REST gives up after 8 s).
const TIMEOUT_MS = 6000;
/** Each uncached read opens four websockets; the registries change when someone edits a device, so a minute is plenty. One entry per home. */
const CACHE_MS = 60_000;

/** The four read-only registry lists. Only these commands are ever sent. */
const COMMANDS = {
  floors: 'config/floor_registry/list',
  areas: 'config/area_registry/list',
  devices: 'config/device_registry/list',
  entities: 'config/entity_registry/list',
} as const;

/** The areas, and the floor each is on (a Home Assistant older than 2024.4 has no floors: the second template is the same without them). */
const TEMPLATE =
  '{% set ns = namespace(f=[], a=[]) %}' +
  "{% for f in floors() %}{% set ns.f = ns.f + [{'id': f, 'name': floor_name(f)}] %}{% endfor %}" +
  "{% for a in areas() %}{% set ns.a = ns.a + [{'id': a, 'name': area_name(a), 'floor': floor_id(a), 'entities': area_entities(a)}] %}{% endfor %}" +
  "{{ {'floors': ns.f, 'areas': ns.a} | tojson }}";
const TEMPLATE_NO_FLOORS =
  '{% set ns = namespace(a=[]) %}' +
  "{% for a in areas() %}{% set ns.a = ns.a + [{'id': a, 'name': area_name(a), 'entities': area_entities(a)}] %}{% endfor %}" +
  "{{ {'floors': [], 'areas': ns.a} | tojson }}";

/** The full registry over the websocket API (needs an admin token). Rejects when any of the four commands fails. */
export async function readRegistryWs(base: string, token: string, WS: SocketFactory, timeoutMs = TIMEOUT_MS): Promise<HaRegistry> {
  const ask = (type: string) => wsCommand(base, token, WS, { type }, FAILURE, timeoutMs);
  const [floors, areas, devices, entities] = await Promise.all([
    // Floors are newer than the rest: a Home Assistant without them answers an error, and the rest is still worth having.
    ask(COMMANDS.floors).catch((): unknown => []),
    ask(COMMANDS.areas),
    ask(COMMANDS.devices),
    ask(COMMANDS.entities),
  ]);
  return registryFromWs({ floors, areas, devices, entities });
}

@injectable()
export class TwinRegistryGateway implements ITwinRegistryGateway {
  // While Home Assistant is busy the last registry is served (up to 30 minutes old), without a marker: it hardly ever changes.
  private readonly cache = guardedCache<HaRegistry>({
    name: 'registry',
    ttlMs: CACHE_MS,
    staleMaxMs: 30 * 60_000,
    maxEntries: MAX_HOMES + 1,
  });

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async read(home: HaHome): Promise<HaRegistry> {
    return (await this.cache.get(home.id, () => this.load(home))).value;
  }

  private async load(home: HaHome): Promise<HaRegistry> {
    await allowHome(home);
    try {
      return await readRegistryWs(home.baseUrl, home.token, HaWebSocket);
    } catch {
      return this.fromTemplate(home); // a token that is not an admin's cannot read the registries
    }
  }

  private async fromTemplate(home: HaHome): Promise<HaRegistry> {
    for (const template of [TEMPLATE, TEMPLATE_NO_FLOORS]) {
      const res = await this.ha.fetchOf(home)('template', { method: 'POST', body: JSON.stringify({ template }) });
      if (res.ok) return registryFromTemplate(JSON.parse(await res.text()));
    }
    throw new Error('Home Assistant could not list its areas');
  }
}
