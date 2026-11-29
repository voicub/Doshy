import { FakeBase } from '@test/support/fake-base';
import type { IHaAreasClient } from '@/features/devices/domain/ha-areas.http.repository.interface';
import type { HaArea } from '@/features/devices/domain/ha-areas.utils';

/** In-memory area list of one home. */
export class FakeHaAreasClient extends FakeBase<keyof IHaAreasClient> implements IHaAreasClient {
  constructor(
    private areas: HaArea[] = [],
    private entityArea: Record<string, string | null> = {},
  ) {
    super();
  }

  /** What the next `fetch` answers. */
  set(areas: HaArea[], entityArea: Record<string, string | null> = {}): void {
    this.areas = areas;
    this.entityArea = entityArea;
  }

  async fetch() {
    const answer = { areas: this.areas, entityArea: this.entityArea }; // what was set when the call was made
    await this.enter('fetch', []);
    return answer;
  }
}
