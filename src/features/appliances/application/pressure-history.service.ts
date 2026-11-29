import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import { pressureSamples } from '@/features/appliances/domain/pressure-history.utils';
import type { Sample } from '@/features/appliances/domain/pressure-trend.utils';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

/**
 * The last `hours` of one barometer from Home Assistant's history as hPa samples (`points` at most; a weather entity is asked for its `pressure` attribute).
 * `unit` is the unit the entity's own values are in. Rejects with the server's message when the history cannot be read.
 */
export async function loadPressureSamples(
  entity: string,
  unit: unknown,
  hours: number,
  points: number,
  signal?: AbortSignal,
): Promise<Sample[]> {
  const history = getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository);
  const r = await history.fetchHistory([entity], hours, {
    points,
    attrs: entity.startsWith('weather.') ? ['pressure'] : undefined,
    signal,
  });
  return pressureSamples(r.series, entity, unit ?? 'hPa');
}
