import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ISeriesGateway } from '@/features/time-machine/domain/series.gateway.interface';
import type { SeriesBundle } from '@/features/time-machine/domain/series.model';

/** The bundle per call; `load(home, entities, from, to, points)` records its arguments. */
export class FakeSeriesGateway extends FakeBase<keyof ISeriesGateway> implements ISeriesGateway {
  constructor(
    private readonly answer: (entities: string[], from: number, to: number) => SeriesBundle = (
      _e,
      from,
      to,
    ) => ({ from, to, series: {} }),
  ) {
    super();
  }

  async load(
    home: HaHome,
    entities: string[],
    from: number,
    to: number,
    points: number,
  ): Promise<SeriesBundle> {
    await this.enter('load', [home, entities, from, to, points]);
    return this.answer(entities, from, to);
  }
}
