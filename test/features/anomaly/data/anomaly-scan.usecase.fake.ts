import { FakeBase } from '@test/support/fake-base';
import type {
  AnomalyScan,
  IAnomalyScanUseCase,
} from '@/features/anomaly/domain/anomaly-scan.usecase.interface';
import type { Watch } from '@/features/anomaly/domain/anomaly.utils';

export class FakeAnomalyScanUseCase
  extends FakeBase<keyof IAnomalyScanUseCase>
  implements IAnomalyScanUseCase
{
  constructor(public result: AnomalyScan = { raw: [], wire: null }) {
    super();
  }

  async scan(watch: Watch, signal: AbortSignal, fresh: boolean): Promise<AnomalyScan> {
    await this.enter('scan', [watch, signal, fresh]);
    return this.result;
  }
}
