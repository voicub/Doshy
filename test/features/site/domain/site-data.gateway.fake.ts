import { FakeBase } from '@test/support/fake-base';
import type { ISiteDataGateway } from '@/features/site/domain/site-data.gateway.interface';
import type { SiteDataEntry } from '@/features/site/domain/site-data.repository.interface';
import type { SiteData } from '@/features/site/domain/site.model';

/** A third party that answers a data set built from the place asked for (empty by default). */
export class FakeSiteDataGateway
  extends FakeBase<keyof ISiteDataGateway>
  implements ISiteDataGateway
{
  complete = true;

  async build(lat: number, lon: number, radius: number, now: number): Promise<SiteDataEntry> {
    await this.enter('build', [lat, lon, radius, now]);
    const data: SiteData = {
      version: 1,
      center: { lat, lon },
      radius,
      fetchedAt: now,
      buildings: [],
      trees: [],
      areas: [],
      roads: [],
      attribution: [],
      notes: [],
    };
    return { data, complete: this.complete };
  }
}
