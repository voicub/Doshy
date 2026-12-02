import { FakeBase } from '@test/support/fake-base';
import type { EventsRequest, EventsWire } from '@/features/time-machine/domain/events.model';
import type { IEventsRepository } from '@/features/time-machine/domain/events.repository.interface';

/** The wire the server would give: one `on` line per asked entity at `from`, or what `answer` builds. */
export class FakeEventsRepository
  extends FakeBase<keyof IEventsRepository>
  implements IEventsRepository
{
  constructor(
    private readonly answer: (req: EventsRequest) => EventsWire = (req) => ({
      from: req.from,
      to: req.to,
      entries: req.entities.map((entity, i) => ({ t: req.from + i, entity, state: 'on' })),
      truncated: false,
    }),
  ) {
    super();
  }

  async load(req: EventsRequest, signal?: AbortSignal): Promise<EventsWire> {
    await this.enter('load', [req, signal]);
    signal?.throwIfAborted();
    return this.answer(req);
  }
}
