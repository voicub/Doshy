import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ReplayHours, ReplayWire } from '@/features/replay/domain/timeline.utils';

/** Home Assistant's history for the replay scrubber, shaped into the compact wire format. Server only. */
export interface IReplayHistoryGateway {
  /**
   * Every entity's changes over the last `hours`, from one query with attributes (lights, covers, climate...) and one without (the rest). Cached about two
   * minutes per home, entity list and span; concurrent callers share one fetch. Throws when Home Assistant cannot be asked.
   */
  load(home: HaHome, entities: string[], hours: ReplayHours): Promise<ReplayWire>;
}
