import { FakeBase } from '@test/support/fake-base';
import { series, wire } from '@test/features/anomaly/domain/anomaly.utils.fixture';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IAnomalyHistoryGateway } from '@/features/anomaly/domain/anomaly-history.gateway.interface';
import type { AnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

export class FakeAnomalyHistoryGateway
  extends FakeBase<keyof IAnomalyHistoryGateway>
  implements IAnomalyHistoryGateway
{
  /** What `read` answers, one wire per call unless the test replaces it. */
  answer: (entities: readonly string[]) => AnomalyWire = (entities) =>
    wire(Object.fromEntries(entities.map((e) => [e, series(() => 20)])));

  async read(
    home: HaHome,
    entities: readonly string[],
    days: number,
    now: number,
  ): Promise<AnomalyWire> {
    await this.enter('read', [home, entities, days, now]);
    return this.answer(entities);
  }
}

