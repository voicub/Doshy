import { FakeBase } from '@test/support/fake-base';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { RoutinePlan } from '@/features/routines/domain/routines-plan.utils';
import type {
  IRoutinesScanService,
  Scan,
} from '@/features/routines/domain/routines-scan.service.interface';

/** In-memory scan: answers `scan` for every call (a test sets it before the call). */
export class FakeRoutinesScanService
  extends FakeBase<keyof IRoutinesScanService>
  implements IRoutinesScanService
{
  result: Scan = { suggestions: [], scannedAt: 1_000, notes: [] };

  async scan(
    plan: RoutinePlan,
    _states: Record<string, HAState>,
    opts: { fresh: boolean; signal?: AbortSignal; now?: number },
  ): Promise<Scan> {
    await this.enter('scan', [plan.entities, opts.fresh]);
    return this.result;
  }
}
