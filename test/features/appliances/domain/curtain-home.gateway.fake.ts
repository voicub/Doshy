import type {
  EntityReading,
  ICurtainHomeGateway,
  ICurtainHomeLink,
} from '@/features/appliances/domain/curtain-automation.gateway.interface';
import { FakeBase } from '@test/support/fake-base';

/**
 * In-memory Home Assistant for the dawn rule. `readings` is what it knows; `commands` records every cover command sent (`'close cover.blind'`). `main` and `extra`
 * say whether the built-in home and any extra home are set up; `connect` hands out nothing when the plan's home is the main one and it is not.
 */
export class FakeCurtainHomeGateway
  extends FakeBase<keyof ICurtainHomeGateway>
  implements ICurtainHomeGateway
{
  main = true;
  extra = false;
  readings: Record<string, EntityReading> = {};
  readonly commands: string[] = [];

  hasMainHome(): boolean {
    this.record('hasMainHome', []);
    return this.main;
  }

  configured(): boolean {
    this.record('configured', []);
    return this.main || this.extra;
  }

  connect(dashboardId: number): ICurtainHomeLink | null {
    this.record('connect', [dashboardId]);
    if (!this.main) return null;
    return {
      read: async (ids) =>
        new Map(ids.flatMap((id) => (this.readings[id] ? [[id, this.readings[id]] as const] : []))),
      command: async (action, entity) => {
        this.commands.push(`${action} ${entity}`);
        return { ok: true };
      },
    };
  }
}
