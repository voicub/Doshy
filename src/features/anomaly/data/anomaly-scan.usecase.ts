// Browser orchestration only: one bounded history response, then yield between sensors.
import { inject, injectable } from 'inversify';
import type { IAnomalyHistoryClient } from '@/features/anomaly/domain/anomaly-history.http.repository.interface';
import { historyEntities } from '@/features/anomaly/domain/anomaly-plan.utils';
import type {
  AnomalyScan,
  IAnomalyScanUseCase,
} from '@/features/anomaly/domain/anomaly-scan.usecase.interface';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';
import { finish, inspect, prepare, type Watch } from '@/features/anomaly/domain/anomaly.utils';

const SLICE_MS = 10; // the longest the rules run before the screen gets a turn

@injectable()
export class AnomalyScanUseCase implements IAnomalyScanUseCase {
  constructor(
    @inject(ANOMALY_TYPES.HistoryClient) private readonly history: IAnomalyHistoryClient,
  ) {}

  async scan(watch: Watch, signal: AbortSignal, fresh: boolean): Promise<AnomalyScan> {
    const entities = historyEntities(watch.subjects);
    const wire = entities.length ? await this.history.read(entities, fresh, signal) : watch.wire;
    const prepared = prepare({ ...watch, wire, zone: wire?.zone ?? watch.zone });
    const all = [];
    let slice = performance.now();
    for (const subject of prepared.subjects) {
      signal.throwIfAborted();
      all.push(...inspect(prepared, subject));
      if (performance.now() - slice > SLICE_MS) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        slice = performance.now();
      }
    }
    signal.throwIfAborted();
    return { raw: finish(all), wire };
  }
}
