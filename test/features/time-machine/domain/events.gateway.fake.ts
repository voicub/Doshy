import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { IEventsGateway } from '@/features/time-machine/domain/events.gateway.interface';
import type { EventsWire } from '@/features/time-machine/domain/events.model';

/** The wire answer per call; `load(home, entities, from, to)` records its arguments. */
export class FakeEventsGateway extends FakeBase<keyof IEventsGateway> implements IEventsGateway {
  constructor(
    private readonly answer: (from: number, to: number) => EventsWire = (from, to) => ({
      from,
      to,
      entries: [],
      truncated: false,
    }),
  ) {
    super();
  }

  async load(home: HaHome, entities: string[], from: number, to: number): Promise<EventsWire> {
    await this.enter('load', [home, entities, from, to]);
    return this.answer(from, to);
  }
}
