import { FakeBase } from '@test/support/fake-base';
import { NOW, series, wire } from '@test/features/anomaly/domain/anomaly.utils.fixture';
import type { IAnomalyHistoryClient } from '@/features/anomaly/domain/anomaly-history.http.repository.interface';
import type { AnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

export class FakeAnomalyHistoryClient
  extends FakeBase<keyof IAnomalyHistoryClient>
  implements IAnomalyHistoryClient
{
  answer: (entities: readonly string[]) => AnomalyWire = (entities) =>
    wire(Object.fromEntries(entities.map((e) => [e, series(() => 20)])), {}, NOW);

  async read(
    entities: readonly string[],
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<AnomalyWire> {
    await this.enter('read', [entities, fresh, signal]);
    return this.answer(entities);
  }
}
