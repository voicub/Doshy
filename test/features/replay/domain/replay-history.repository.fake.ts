import { FakeBase } from '@test/support/fake-base';
import type { IReplayHistoryRepository } from '@/features/replay/domain/replay-history.repository.interface';
import type { ReplayHours, Timeline } from '@/features/replay/domain/timeline.utils';

type Answer = Timeline | ((entities: readonly string[], hours: ReplayHours) => Timeline);

/** The history the server would give: a fixed Timeline, or a function of the entities and the span. Rejects with the abort reason when the signal is aborted while held. */
export class FakeReplayHistoryRepository
  extends FakeBase<keyof IReplayHistoryRepository>
  implements IReplayHistoryRepository
{
  constructor(private readonly answer: Answer) {
    super();
  }

  async load(
    entities: readonly string[],
    hours: ReplayHours,
    signal: AbortSignal,
  ): Promise<Timeline> {
    await this.enter('load', [entities, hours, signal]);
    signal.throwIfAborted();
    return typeof this.answer === 'function' ? this.answer(entities, hours) : this.answer;
  }
}
