// The Map's way into one Home Assistant: the REST states and the WebSocket commands. Tests pass a fake socket class, so they can never reach a real Home Assistant.
import { inject, injectable } from 'inversify';
import { allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { MapError, UNREACHABLE } from '@/features/map/domain/map.errors';
import type { IMapGateway } from '@/features/map/domain/map.gateway.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import { MAP_COMMANDS, type HaState } from '@/features/map/domain/map-zones.utils';
import { wsCommand, type SocketFactory } from '@/core/services/home-assistant/ha-ws-command.utils';

@injectable()
export class MapGateway implements IMapGateway {
  constructor(
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(MAP_TYPES.SocketFactory) private readonly sockets: SocketFactory,
  ) {}

  allow(home: HaHome): Promise<void> {
    return allowHome(home);
  }

  async states(home: HaHome): Promise<HaState[]> {
    const res = await this.ha.fetchOf(home)('states');
    if (!res.ok) throw new MapError(502, UNREACHABLE);
    const list: unknown = await res.json();
    return Array.isArray(list) ? (list as HaState[]) : [];
  }

  /** A bug in a command builder can never send something else: only the 8 whitelisted commands pass. */
  async run(home: HaHome, command: Record<string, unknown>): Promise<unknown> {
    if (typeof command.type !== 'string' || !MAP_COMMANDS.includes(command.type))
      throw new MapError(500, 'That command is not allowed.');
    return wsCommand(
      home.baseUrl,
      home.token,
      this.sockets,
      command,
      'Home Assistant did not accept the command',
    );
  }
}
