import { gzipSync } from 'node:zlib';
import { FakeBase } from '@test/support/fake-base';
import type { ISiteCityGateway } from '@/features/site/domain/site-city.gateway.interface';
import type { CityQuery } from '@/features/site/domain/site-city.utils';

export const CITY_OBJ = '# exported with vectiler\n\no b1\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';

/** Vectiler in memory: every run answers the gzip of `obj`. `active` and `peak` say how many runs were going at once. */
export class FakeSiteCityGateway
  extends FakeBase<keyof ISiteCityGateway>
  implements ISiteCityGateway
{
  obj = CITY_OBJ;
  active = 0;
  peak = 0;

  async run(query: CityQuery, apiKey: string): Promise<Uint8Array> {
    this.active += 1;
    this.peak = Math.max(this.peak, this.active);
    try {
      await this.enter('run', [query, apiKey]);
      return gzipSync(this.obj);
    } finally {
      this.active -= 1;
    }
  }
}
