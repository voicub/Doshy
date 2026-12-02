import { FakeBase } from '@test/support/fake-base';
import type { SeriesBundle, SeriesRequest } from '@/features/time-machine/domain/series.model';
import type { ISeriesRepository } from '@/features/time-machine/domain/series.repository.interface';

/** The bundle the server would give: one numeric series per asked entity, or what `answer` builds. Rejects with the abort reason when the signal is aborted while held. */
export class FakeSeriesRepository
  extends FakeBase<keyof ISeriesRepository>
  implements ISeriesRepository
{
  constructor(
    private readonly answer: (req: SeriesRequest) => SeriesBundle = (req) => ({
      from: req.from,
      to: req.to,
      series: Object.fromEntries(
        req.entities.map((id) => [
          id,
          { kind: 'state' as const, t: [req.from], s: ['on'], source: 'history' as const },
        ]),
      ),
    }),
  ) {
    super();
  }

  async load(req: SeriesRequest, signal?: AbortSignal): Promise<SeriesBundle> {
    await this.enter('load', [req, signal]);
    signal?.throwIfAborted();
    return this.answer(req);
  }
}
