import { FakeBase } from '@test/support/fake-base';
import type { IMdiCacheRepository } from '@/features/mdi-icons/domain/mdi-cache.repository.interface';
import { EMPTY_CACHE, type MdiCache } from '@/features/mdi-icons/domain/mdi.utils';

/** The cache kept on the device, in memory: `saved` is what a page load would read. */
export class FakeMdiCacheRepository
  extends FakeBase<keyof IMdiCacheRepository>
  implements IMdiCacheRepository
{
  saved: MdiCache;

  constructor(saved: MdiCache = EMPTY_CACHE) {
    super();
    this.saved = saved;
  }

  read(): MdiCache {
    this.record('read', []);
    return this.saved;
  }

  write(cache: MdiCache): void {
    this.record('write', [cache]);
    this.saved = cache;
  }
}
