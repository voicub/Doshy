import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IReplayHistoryGateway } from '@/features/replay/domain/replay-history.gateway.interface';
import type { ReplayHours, ReplayWire } from '@/features/replay/domain/timeline.utils';

/** The wire answer per call; `load(home, entities, hours)` records its arguments. */
export class FakeReplayHistoryGateway
  extends FakeBase<keyof IReplayHistoryGateway>
  implements IReplayHistoryGateway
{
  constructor(private readonly answer: (entities: string[], hours: ReplayHours) => ReplayWire) {
    super();
  }

  async load(home: HaHome, entities: string[], hours: ReplayHours): Promise<ReplayWire> {
    await this.enter('load', [home, entities, hours]);
    return this.answer(entities, hours);
  }
}
