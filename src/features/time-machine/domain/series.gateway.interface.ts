import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { SeriesBundle } from './series.model';

/** Server only: Home Assistant history plus long-term statistics, shaped into a `SeriesBundle`. Read only. */
export interface ISeriesGateway {
  load(
    home: HaHome,
    entities: string[],
    from: number,
    to: number,
    points: number,
  ): Promise<SeriesBundle>;
}
