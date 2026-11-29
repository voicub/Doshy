import type { CurtainCache } from '@/features/appliances/domain/curtain-automation.model';
import type {
  ICurtainAutomationService,
  TickOutcome,
} from '@/features/appliances/domain/curtain-automation.service.interface';
import { FakeBase } from '@test/support/fake-base';

/** The dawn rule loop without a timer: `start` flips `running`, `tick` answers `outcome`. */
export class FakeCurtainAutomationService
  extends FakeBase<keyof ICurtainAutomationService>
  implements ICurtainAutomationService
{
  running = false;
  outcome: TickOutcome = 'ok';

  start(firstTickMs?: number): boolean {
    this.record('start', [firstTickMs]);
    if (this.running) return false;
    this.running = true;
    return true;
  }

  stop(): void {
    this.record('stop', []);
    this.running = false;
  }

  isRunning(): boolean {
    this.record('isRunning', []);
    return this.running;
  }

  async tick(cache?: CurtainCache): Promise<TickOutcome> {
    await this.enter('tick', [cache]);
    return this.outcome;
  }
}
