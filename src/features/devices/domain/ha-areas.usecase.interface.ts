import type { AreasPayload } from '@/features/devices/domain/ha-areas.gateway.interface';

export interface IHaAreasUseCase {
  /** The areas of the home a request is about. Unknown home or Home Assistant down: throws (HttpError keeps its status). */
  areas(req: Request): Promise<AreasPayload>;
}
