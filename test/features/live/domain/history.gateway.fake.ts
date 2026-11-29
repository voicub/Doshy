import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IHistoryGateway } from '@/features/live/domain/history.gateway.interface';
import type { HistoryResult } from '@/features/live/domain/history.repository.interface';

/** Answers every query with `result`; `callsTo('load')` has `[home, entities, attrs, hours, points]` of each one. */
export class FakeHistoryGateway extends FakeBase<keyof IHistoryGateway> implements IHistoryGateway {
  constructor(public result: HistoryResult = { from: 0, to: 1, series: {} }) {
    super();
  }

  async load(
    home: HaHome,
    entities: string[],
    attrs: string[],
    hours: number,
    points: number,
  ): Promise<HistoryResult> {
    await this.enter('load', [home, entities, attrs, hours, points]);
    return this.result;
  }
}
